package dev.pokegame.friends

import dev.pokegame.battle.Action
import dev.pokegame.battle.BattleEngine
import dev.pokegame.battle.BattleEvent
import dev.pokegame.battle.BattleState
import dev.pokegame.battle.Combatant
import dev.pokegame.battle.Outcome
import dev.pokegame.battle.Phase
import dev.pokegame.battle.SideId
import dev.pokegame.battle.TurnResult
import dev.pokegame.battle.awaiting
import dev.pokegame.battle.randomAction
import dev.pokegame.battle.versusRules
import dev.pokegame.battle.viewFor
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.GlobalItem
import dev.pokegame.pokedex.Pokedex
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import org.slf4j.LoggerFactory
import kotlin.random.Random
import kotlin.time.Duration
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/** With what two friends fight: their own teams as they are, or saved teams of level 50. */
@Serializable
enum class FriendBattleMode(val id: String) {
    @SerialName("normal")
    NORMAL("normal"),

    @SerialName("even")
    EVEN("even"),
}

/**
 * One of the two who fight: what the other one sees of them, and the Pokémon they start with.
 * [copyIds] are the copies those are, in the same order; none in an even battle.
 */
class Fighter(val person: FriendResponse, val team: List<NewPokemon>, val copyIds: List<Long> = emptyList())

/**
 * A battle between two friends who are both there, [one] and [two]. The engine plays it; here are
 * its clock, what each one has chosen and what each one is told. Each turn lasts [turnTime], and
 * whoever has not chosen by then does something at random. Whoever leaves, or does not come back in
 * time, loses; before both have arrived there is no battle, and it is called off.
 *
 * It ends once, in [finish], which saves what it gives in [battles], or in [cancel], which gives
 * nothing. Then [finished] is told that both are free again.
 */
class BattleRoom(
    id: String,
    private val mode: FriendBattleMode,
    private val one: Fighter,
    private val two: Fighter,
    private val battles: FriendBattleRepository,
    private val scope: CoroutineScope,
    back: Duration,
    private val turnTime: Duration,
    private val random: Random = Random.Default,
    private val finished: () -> Unit,
) : LiveRoom(id, setOf(one.person.id, two.person.id), scope, back) {
    /** Null until both have arrived */
    private var state: BattleState? = null

    /** Grows each time the battle goes on, so what is chosen or runs out too late is told apart */
    private var version = 0
    private val chosen = mutableMapOf<SideId, Action>()
    private var turnStarted: TimeMark = TimeSource.Monotonic.markNow()
    private var clock: Job? = null

    private fun sideOf(userId: Long): SideId = if (userId == one.person.id) SideId.PLAYER else SideId.RIVAL

    private fun friendOf(userId: Long): FriendResponse = (if (userId == one.person.id) two else one).person

    override suspend fun joined(userId: Long) {
        val state = state
        if (state != null) {
            tell(userId, viewOf(state, userId, events = null))
        } else if (everyoneConnected) {
            safely {
                val globals = battles.globalItems(one.person.id, two.person.id)
                val rules = versusRules(experience = mode == FriendBattleMode.NORMAL)
                    .withGlobalItems(globals.getValue(one.person.id), globals.getValue(two.person.id))
                val upgrades = battles.experienceUpgrades(one.person.id, two.person.id)
                val own = rules.withUpgrades(upgrades.getValue(one.person.id), upgrades.getValue(two.person.id))
                goOn(BattleEngine.start(one.team, two.team, own, random))
            }
        } else {
            tell(userId, LiveEvent.Waiting(id, mode, friendOf(userId)))
        }
    }

    /** The other one is not told: they may be back before anyone notices */
    override suspend fun left(userId: Long) = Unit

    override suspend fun received(userId: Long, command: LiveCommand) {
        when (command) {
            is LiveCommand.Act -> choose(userId, command)
            LiveCommand.Forfeit -> abandoned(userId)
            else -> tell(userId, LiveEvent.Failed(LiveError.INVALID))
        }
    }

    override suspend fun abandoned(userId: Long?) {
        val loser = userId?.let(::sideOf) ?: return cancel()
        // Someone may never arrive: nothing was fought, so nobody wins
        val state = state ?: return cancel()
        safely { finish(BattleEngine.forfeit(state, loser), forfeit = loser) }
    }

    override fun ended() {
        clock?.cancel()
        finished()
    }

    private suspend fun choose(userId: Long, command: LiveCommand.Act) {
        val side = sideOf(userId)
        val state = state
        if (state == null || command.version != version || side !in state.awaiting || side in chosen) {
            return tell(userId, LiveEvent.Failed(LiveError.TOO_LATE))
        }
        if (!BattleEngine.allows(state, side, command.action)) {
            return tell(userId, LiveEvent.Failed(LiveError.NOT_ALLOWED))
        }
        chosen[side] = command.action
        if (chosen.keys.containsAll(state.awaiting)) safely { play(state) }
    }

    /** Whoever has not chosen in the turn of [of] does it at random. */
    private suspend fun timeUp(of: Int) = alone {
        val state = state
        if (state != null && version == of) {
            // This is the clock itself: stopping it would leave the turn halfway
            clock = null
            safely {
                (state.awaiting - chosen.keys).forEach { chosen[it] = state.randomAction(it, random) }
                play(state)
            }
        }
    }

    private suspend fun play(state: BattleState) = goOn(BattleEngine.playVersus(state, chosen.toMap(), random))

    /**
     * The battle is now as in [first], and waits for the players again. The turns in which neither
     * has anything to choose are played at once.
     */
    private suspend fun goOn(first: TurnResult) {
        var result = first
        while (result.state.phase != Phase.ENDED && result.state.awaiting.isEmpty()) {
            val next = BattleEngine.playVersus(result.state, emptyMap(), random)
            result = TurnResult(next.state, result.events + next.events)
        }
        if (result.state.phase == Phase.ENDED) return finish(result)
        advance(result.state)
        clock?.cancel()
        val current = version
        if (mode == FriendBattleMode.NORMAL) scope.launch { keepHolding() }
        clock = scope.launch {
            delay(turnTime)
            timeUp(current)
        }
        players.forEach { tell(it, viewOf(result.state, it, result.events)) }
    }

    private fun advance(next: BattleState) {
        state = next
        version++
        chosen.clear()
        turnStarted = TimeSource.Monotonic.markNow()
    }

    /**
     * The end of the battle, however it came: the last one fainted, or the side in [forfeit] gave it
     * up or did not come back. It happens once, as everything in a room goes one at a time and
     * nothing else does once it is over. What it gives is saved before telling anyone: if it cannot
     * be, the battle is called off.
     */
    private suspend fun finish(last: TurnResult, forfeit: SideId? = null) {
        val (winner, loser) = if (last.state.outcome == Outcome.WON) one to two else two to one
        val gains = battles.finish(
            EndedBattle(
                id,
                mode,
                winner.person.id,
                loser.person.id,
                forfeit != null,
                mapOf(
                    one.person.id to one.progress(last.state.player.members),
                    two.person.id to two.progress(last.state.rival.members),
                ),
                last.state.rules.has(if (winner == one) SideId.PLAYER else SideId.RIVAL, GlobalItem.AMULET_COIN),
                CampBattle(
                    last.state,
                    mapOf(
                        one.person.id to (SideId.PLAYER to one.copyIds),
                        two.person.id to (SideId.RIVAL to two.copyIds),
                    ),
                    random,
                ),
            ),
        )
        val events = last.events.map { event ->
            if (event !is BattleEvent.Evolved) return@map event
            val owner = if (event.side == SideId.PLAYER) one else two
            event.copy(shed = gains.getValue(owner.person.id).copies.find { it.copyId == owner.copyIds[event.index] }?.shed)
        }
        advance(last.state)
        end(players.associateWith { viewOf(last.state, it, events, forfeit, gains.getValue(it)) })
    }

    /** What the battle gave the copies of [this], which are now as in [members]. Nothing in an even one. */
    private fun Fighter.progress(members: List<Combatant>): List<CopyProgress> =
        copyIds.mapIndexedNotNull { index, copyId ->
            val before = team[index]
            val after = members[index].pokemon
            val gained = after.totalExperience() - before.totalExperience()
            CopyProgress(copyId, gained, before.pokemonId, after.pokemonId, after.ability).takeIf { gained > 0 }
        }

    private fun NewPokemon.totalExperience() = Pokedex.experienceTotals(pokemonId)[level - 1] + experience

    /** Nobody wins, nothing is saved and the copies are free again. */
    private suspend fun cancel() {
        try {
            battles.free(id)
        } catch (exception: CancellationException) {
            throw exception
        } catch (exception: Exception) {
            // They will be on their own in a few minutes
            log.error("The copies of a battle between friends are still held", exception)
        }
        end(players.associateWith { LiveEvent.Cancelled })
    }

    /** A failure does not matter: the next turn tries again, well before they are let go. */
    private suspend fun keepHolding() {
        try {
            battles.keepHolding(id)
        } catch (exception: CancellationException) {
            throw exception
        } catch (exception: Exception) {
            log.warn("The copies of a battle between friends could not be held for longer", exception)
        }
    }

    /** If the engine cannot go on, the battle is called off instead of keeping both waiting. */
    private suspend fun safely(block: suspend () -> Unit) {
        try {
            block()
        } catch (exception: CancellationException) {
            throw exception
        } catch (exception: Exception) {
            log.error("A battle between friends failed", exception)
            if (!isOver) cancel()
        }
    }

    private fun viewOf(
        state: BattleState,
        userId: Long,
        events: List<BattleEvent>?,
        forfeit: SideId? = null,
        gains: BattleGains? = null,
    ): LiveEvent {
        val side = sideOf(userId)
        return LiveEvent.Battle(
            id,
            version,
            mode,
            friendOf(userId),
            state.viewFor(side),
            events?.viewFor(side),
            side in chosen,
            (turnTime - turnStarted.elapsedNow()).coerceAtLeast(Duration.ZERO).inWholeMilliseconds,
            turnTime.inWholeMilliseconds,
            forfeit?.let { if (it == side) SideId.PLAYER else SideId.RIVAL },
            gains?.toResponse(),
        )
    }

    private companion object {
        val log = LoggerFactory.getLogger(BattleRoom::class.java)
    }
}
