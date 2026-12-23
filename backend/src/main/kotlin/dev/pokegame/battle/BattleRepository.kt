package dev.pokegame.battle

import dev.pokegame.arcade.saveBattleRun
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.holdAnother
import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.captures.spendBerry
import dev.pokegame.captures.teamCopies
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.raiseBattleStreak
import dev.pokegame.reputation.reputationOf
import dev.pokegame.reputation.resetBattleStreak
import dev.pokegame.shop.itemsOf
import dev.pokegame.users.Users
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import kotlin.random.Random

private object Battles : Table("battles") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val mode = varchar("mode", 8)
    val version = integer("version").default(1)
    val copyIds = varchar("copy_ids", 160)
    val state = text("state")
    val runWins = integer("run_wins").default(0)

    override val primaryKey = PrimaryKey(id)
}

/** Where a battle is played; [id] is how the API names it */
enum class BattleMode(val id: String) {
    STORY("story"),
    ARCADE("arcade"),
    ;

    companion object {
        fun of(id: String): BattleMode? = entries.firstOrNull { it.id == id }
    }
}

/**
 * A saved battle. [streak] counts the story battles won in a row, 0 in an arcade one; [runWins]
 * the arcade battles won in a row in its series, 0 in a story one.
 */
data class Battle(
    val id: Long,
    val mode: BattleMode,
    val version: Int,
    val state: BattleState,
    val streak: Int,
    val runWins: Int = 0,
    /** Only of the one that has just started */
    val events: List<BattleEvent> = emptyList(),
)

/** The member of the team at [index] ate a [berry]: [left] in the bag, and whether it now [holds] another one */
data class EatenBerry(val index: Int, val berry: String, val left: Int, val holds: Boolean)

/** What happened when a turn was asked for */
sealed interface PlayResult {
    /** [balance], [reputation] and [berries] are only there once the battle is over */
    data class Played(
        val battle: Battle,
        val events: List<BattleEvent>,
        val balance: Money? = null,
        val reputation: ReputationState? = null,
        val berries: List<EatenBerry>? = null,
    ) : PlayResult

    data object NotFound : PlayResult
    data object Ended : PlayResult
    data object Stale : PlayResult
    data object Invalid : PlayResult
}

/** A copy as it goes into a battle, without the item it holds: battles between friends have none */
internal fun PokemonCopy.toBattle() =
    NewPokemon(pokemonId, shiny, level, nature, ability, gender, moves, experience, nickname, statPoints)

/** The team of the user, ready for a battle; empty when they have none. Inside a transaction only. */
fun battleTeam(userId: Long): List<NewPokemon> = teamCopies(userId).map { it.toBattle() }

/** Forgets the battle of the user, without saving anything of it. Inside a transaction only. */
fun dropBattle(userId: Long) {
    Battles.deleteWhere { Battles.userId eq userId }
}

/** Keeps the battle of each user and saves what it gave once it is over */
class BattleRepository(private val database: Database, private val random: Random = Random.Default) {
    /**
     * Starts a battle with the team of the user, in the place of the one they had; leaving a story
     * one halfway loses the streak, and the berries eaten in either are replaced first. Null when
     * they have no team.
     */
    suspend fun start(userId: Long, mode: BattleMode): Battle? = query {
        lock(userId)
        if (teamCopies(userId).isEmpty()) {
            return@query null
        }
        val before = Battles.selectAll().where { Battles.userId eq userId }.singleOrNull()
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        val copies = teamCopies(userId)
        if (before != null && before[Battles.mode] == BattleMode.STORY.id && before.state().phase != Phase.ENDED) {
            resetBattleStreak(userId)
        }

        val team = copies.map { it.toBattle().copy(heldItem = it.heldItem) }
        // A series goes on only from an arcade battle that was won; any other way out ends it
        var runWins = 0
        if (before != null && before[Battles.mode] == BattleMode.ARCADE.id) {
            val won = before.state().outcome == Outcome.WON
            if (mode == BattleMode.ARCADE && won) {
                runWins = before[Battles.runWins]
            } else {
                saveBattleRun(userId, before[Battles.runWins])
            }
        }
        val rival = rivalFor(mode, team, reputationOf(userId).level, streakOf(userId, mode), random)
        val (state, events) = BattleEngine.start(team, rival.team, rival.rules, random)
        dropBattle(userId)
        val id = Battles.insert {
            it[Battles.userId] = userId
            it[Battles.mode] = mode.id
            it[copyIds] = copies.joinToString(",") { copy -> copy.id.toString() }
            it[Battles.state] = Json.encodeToString(state)
            it[Battles.runWins] = runWins
        }[Battles.id]
        Battle(id, mode, 1, state, streakOf(userId, mode), runWins, events)
    }

    /** The battle of that mode the user has not finished, to go on with it; null when there is none */
    suspend fun current(userId: Long, mode: BattleMode): Battle? = query {
        val row = Battles.selectAll()
            .where { (Battles.userId eq userId) and (Battles.mode eq mode.id) }
            .singleOrNull() ?: return@query null
        val state = row.state().takeIf { it.phase != Phase.ENDED } ?: return@query null
        Battle(row[Battles.id], mode, row[Battles.version], state, streakOf(userId, mode), row[Battles.runWins])
    }

    /**
     * Gives up that battle, which saves nothing of it: a story one ends the streak and an arcade
     * one the series, which is then ranked. The berries eaten in it are gone, and replaced as in any
     * other ending. One that is over is left as it is. Null when the user has no such battle.
     */
    suspend fun abandon(userId: Long, battleId: Long): List<EatenBerry>? = query {
        lock(userId)
        val row = Battles.selectAll()
            .where { (Battles.id eq battleId) and (Battles.userId eq userId) }
            .forUpdate()
            .singleOrNull() ?: return@query null
        if (row.state().phase == Phase.ENDED) {
            emptyList()
        } else {
            if (row[Battles.mode] == BattleMode.STORY.id) {
                resetBattleStreak(userId)
            } else {
                saveBattleRun(userId, row[Battles.runWins])
            }
            dropBattle(userId)
            replaceBerries(userId, row.copyIds(), row.state())
        }
    }

    /**
     * Plays [action] on that battle, which must be at [version]. The berries eaten in it are gone
     * at once. When it ends, the experience,
     * levels and evolutions of the team, the money, the reputation and the streak are saved in the
     * same transaction.
     */
    suspend fun play(userId: Long, battleId: Long, version: Int, action: Action): PlayResult = query {
        lock(userId)
        val row = Battles.selectAll()
            .where { (Battles.id eq battleId) and (Battles.userId eq userId) }
            .forUpdate()
            .singleOrNull() ?: return@query PlayResult.NotFound
        val state = row.state()
        if (state.phase == Phase.ENDED) {
            return@query PlayResult.Ended
        }
        if (row[Battles.version] != version) {
            return@query PlayResult.Stale
        }
        val result = turn(state, action) ?: return@query PlayResult.Invalid

        spendBerries(userId, row.copyIds(), state, result.state)
        val mode = checkNotNull(BattleMode.of(row[Battles.mode]))
        var runWins = row[Battles.runWins]
        val ended = result.state.phase == Phase.ENDED
        if (ended && mode == BattleMode.ARCADE && result.state.outcome == Outcome.WON) {
            runWins++
        }
        Battles.update({ Battles.id eq battleId }) {
            it[Battles.version] = version + 1
            it[Battles.state] = Json.encodeToString(result.state)
            it[Battles.runWins] = runWins
        }
        var balance: Money? = null
        var reputation: ReputationState? = null
        var berries: List<EatenBerry>? = null
        if (result.state.phase == Phase.ENDED) {
            saveTeam(userId, row.copyIds(), result)
            berries = replaceBerries(userId, row.copyIds(), result.state)
            val rewards = result.events.filterIsInstance<BattleEvent.Rewards>().singleOrNull()
            balance = addToWallet(userId, Money(rewards?.money?.toLong() ?: 0))
            reputation = rewards?.let { awardReputation(userId, it.reputation) } ?: reputationOf(userId)
            if (mode == BattleMode.STORY) {
                if (result.state.outcome == Outcome.WON) raiseBattleStreak(userId) else resetBattleStreak(userId)
            }
            // Losing or fleeing ends the series, which is then ranked
            if (mode == BattleMode.ARCADE && result.state.outcome != Outcome.WON) {
                saveBattleRun(userId, runWins)
            }
        }
        val battle = Battle(battleId, mode, version + 1, result.state, streakOf(userId, mode), runWins)
        PlayResult.Played(battle, result.events, balance, reputation, berries)
    }

    /** The turn, or the replacement of a fainted Pokémon; null when the action is not allowed */
    private fun turn(state: BattleState, action: Action): TurnResult? = try {
        if (state.phase == Phase.REPLACING) {
            (action as? Action.Switch)?.let { BattleEngine.replace(state, it.index, random) }
        } else {
            BattleEngine.playTurn(state, action, BattleAi.action(state, random), random) { BattleAi.action(it, random) }
        }
    } catch (_: IllegalArgumentException) {
        null
    }

    /** Evolving only happens on the last turn, so only then may the ability have changed */
    private fun saveTeam(userId: Long, copyIds: List<Long>, last: TurnResult) {
        val evolved = last.events.filterIsInstance<BattleEvent.Evolved>()
            .filter { it.side == SideId.PLAYER }
            .associateBy { it.index }
        copyIds.zip(last.state.player.members).forEachIndexed { index, (copyId, member) ->
            val pokemon = member.pokemon
            val from = evolved[index]?.from ?: pokemon.pokemonId
            val ability = pokemon.ability.takeIf { index in evolved }
            saveBattleProgress(userId, copyId, from, pokemon.pokemonId, pokemon.level, pokemon.experience, ability)
        }
    }

    /** Takes from the user the berries eaten between [before] and [after] */
    private fun spendBerries(userId: Long, copyIds: List<Long>, before: BattleState, after: BattleState) {
        val eatenBefore = before.eatenBerries()
        for ((index, berry) in after.eatenBerries()) {
            if (eatenBefore[index] != berry) spendBerry(userId, copyIds[index], berry)
        }
    }

    /** Gives another one to those of a battle that has just ended that ate theirs, and tells how each was left */
    private fun replaceBerries(userId: Long, copyIds: List<Long>, last: BattleState): List<EatenBerry> =
        last.eatenBerries().map { (index, berry) ->
            val holds = holdAnother(userId, copyIds[index], berry)
            EatenBerry(index, berry, itemsOf(userId)[berry] ?: 0, holds)
        }

    /** By the index of each member of the player; the other items come back by themselves */
    private fun BattleState.eatenBerries(): Map<Int, String> = player.members.withIndex()
        .mapNotNull { (index, member) -> member.spentItem?.takeIf(HeldItemCatalog::isBerry)?.let { index to it } }
        .toMap()

    private fun ResultRow.copyIds(): List<Long> = this[Battles.copyIds].split(',').map(String::toLong)

    private fun streakOf(userId: Long, mode: BattleMode) =
        if (mode == BattleMode.STORY) battleStreakOf(userId) else 0

    private fun ResultRow.state(): BattleState = Json.decodeFromString(this[Battles.state])

    /** One battle change at a time for each user */
    private fun lock(userId: Long) {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
