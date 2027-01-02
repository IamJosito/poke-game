package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.BallThrown
import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Boost
import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Ended
import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.FormChanged
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.battle.BattleEvent.LevelUp
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.Revived
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.battle.BattleEvent.RoomChanged
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusActive
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.battle.BattleEvent.SubstituteChanged
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.battle.BattleEvent.TerrainChanged
import dev.pokegame.battle.BattleEvent.Transformed
import dev.pokegame.battle.BattleEvent.Unmasked
import dev.pokegame.battle.BattleEvent.WeatherChanged
import dev.pokegame.items.GlobalItem
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlin.random.Random

/** The rules of a battle between two people; without [experience] nobody gains any nor evolves */
fun versusRules(experience: Boolean) = BattleRules(OpponentKind.FRIEND, givesExperience = experience)

/**
 * The sides of a versus battle that have something to choose: those with somebody to send out or,
 * for a turn, those that are not recharging, charging or in a rampage. It may be neither.
 */
val BattleState.awaiting: Set<SideId>
    get() = when (phase) {
        Phase.CHOOSING -> SideId.entries.filter { team(it).current.lock == null }.toSet()
        Phase.REPLACING -> replacing
        Phase.ENDED -> emptySet()
    }

/** What [side] does when its time runs out: any move it can use, Struggle with none, or who comes out */
fun BattleState.randomAction(side: SideId, random: Random = Random.Default): Action {
    require(side in awaiting) { "That side has nothing to choose" }
    if (phase == Phase.REPLACING) return Action.Switch(choices(side).random(random))
    return Action.UseMove(usableMoves(side).randomOrNull(random)?.id ?: BattleConfig.STRUGGLE)
}

/** A versus battle as one of its players sees it: they are always the player and the moves of the rival are not told */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class VersusView(
    val turn: Int,
    val phase: Phase,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val outcome: Outcome? = null,
    /** Whether they have something to choose now */
    val choosing: Boolean,
    val player: SideResponse,
    val rival: SideResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val weather: WeatherState? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val terrain: TerrainState? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val rooms: Map<Room, Int> = emptyMap(),
    /** The global items of the player in this battle */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val globalItems: List<GlobalItem> = emptyList(),
)

fun BattleState.viewFor(side: SideId): VersusView {
    val own = if (side == SideId.PLAYER) this else mirrored()
    return VersusView(
        own.turn,
        own.phase,
        own.outcome,
        SideId.PLAYER in own.awaiting,
        own.player.toResponse(own, SideId.PLAYER),
        own.rivalSeen(),
        own.weather?.seen(),
        own.terrain?.seen(),
        own.rooms,
        own.rules.globalItems?.get(SideId.PLAYER).orEmpty().sorted(),
    )
}

/**
 * The other side as the player sees it: without what would give away an item nobody has seen, such as
 * a Lucky Egg by the experience or a Shed Shell by being free to leave
 */
private fun BattleState.rivalSeen(): SideResponse {
    val seen = rival.toResponse(this, SideId.RIVAL)
    return seen.copy(members = seen.members.map { it.copy(experience = 0, experienceToNext = 0, trapped = false) })
}

/**
 * What happened as [side] sees it, without the progress of the Pokémon of the other one, which tells
 * their stats, nor what would give away an item nobody has seen or an Illusion
 */
fun List<BattleEvent>.viewFor(side: SideId): List<BattleEvent> =
    (if (side == SideId.PLAYER) this else map { it.mirrored() }).filterNot {
        (it is Experience && it.side == SideId.RIVAL) ||
            (it is LevelUp && it.side == SideId.RIVAL) ||
            (it is Evolved && it.side == SideId.RIVAL)
    }.asSeen()

/** The same battle with the sides the other way round */
internal fun BattleState.mirrored(): BattleState = copy(
    player = rival.mirrored(),
    rival = player.mirrored(),
    outcome = outcome?.mirrored(),
    rules = rules.copy(
        globalItems = rules.globalItems?.mapKeys { it.key.other },
        upgrades = rules.upgrades.mapKeys { it.key.other },
    ),
    defeated = defeated.mapKeys { it.key.other },
    levelledUp = rivalLevelledUp,
    rivalLevelledUp = levelledUp,
    faced = faced.map { Matchup(it.rival, it.player) }.toSet(),
    replacing = replacing.map { it.other }.toSet(),
    futures = futures.mapKeys { it.key.other },
    faintTurns = faintTurns.mapKeys { it.key.other },
    sides = sides.entries.associate { (side, at) -> side.other to at.mirrored() },
    passing = passing.map { it.other }.toSet(),
    pending = pending.mapKeys { it.key.other },
    flinched = flinched.map { it.other }.toSet(),
    struck = struck.mapKeys { it.key.other },
    arrived = arrived.map { it.other }.toSet(),
    wishes = wishes.map { it.other }.toSet(),
    moonlit = moonlit.map { it.other }.toSet(),
    made = made.mapKeys { it.key.other },
    shedding = shedding.map { it.other }.toSet(),
    reviving = reviving.map { it.other }.toSet(),
    weather = weather?.run { copy(extendedBy = extendedBy?.other) },
    terrain = terrain?.run { copy(extendedBy = extendedBy?.other) },
)

/** Whoever brought each item is on the other side now */
private fun Team.mirrored(): Team = copy(
    members = members.map {
        it.copy(
            itemOwner = it.itemOwner?.mirrored(),
            usedItem = it.usedItem?.run { copy(owner = owner.mirrored()) },
        )
    },
)

private fun ItemOwner.mirrored() = copy(side = side.other)

private fun Outcome.mirrored(): Outcome = when (this) {
    Outcome.WON -> Outcome.LOST
    Outcome.LOST -> Outcome.WON
    Outcome.FLED -> Outcome.FLED
    Outcome.CAUGHT -> Outcome.CAUGHT
}

internal fun BattleEvent.mirrored(): BattleEvent = when (this) {
    is Message -> copy(side = side.other)
    is Ability -> copy(side = side.other)
    is Item -> copy(side = side.other)
    is ItemMoved -> copy(side = side.other, emptied = emptied?.other)
    is Boost -> copy(side = side.other)
    is MoveUsed -> copy(side = side.other)
    is Damage -> copy(side = side.other)
    is Heal -> copy(side = side.other)
    is BarrierChanged -> copy(side = side.other)
    is HazardChanged -> copy(side = side.other)
    is Missed -> copy(side = side.other)
    is Critical -> copy(side = side.other)
    is Effectiveness -> copy(side = side.other)
    is StatusApplied -> copy(side = side.other)
    is StatusActive -> copy(side = side.other)
    is StatusCured -> copy(side = side.other)
    is StatChanged -> copy(side = side.other)
    is StagesSet -> copy(side = side.other)
    is Fainted -> copy(side = side.other)
    is Transformed -> copy(side = side.other)
    is Switched -> copy(side = side.other).also { it.arrival = arrival }
    is FormChanged -> copy(side = side.other)
    is Unmasked -> copy(side = side.other)
    is SubstituteChanged -> copy(side = side.other)
    is Revived -> copy(side = side.other)
    is Experience -> copy(side = side.other)
    is LevelUp -> copy(side = side.other)
    is Evolved -> copy(side = side.other)
    is Ended -> copy(outcome = outcome.mirrored())
    is WeatherChanged -> copy(extendedBy = extendedBy?.other)
    is TerrainChanged -> copy(extendedBy = extendedBy?.other)
    is RoomChanged, is BallThrown, is Rewards -> this
}
