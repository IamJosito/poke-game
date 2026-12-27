package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.TerrainChanged
import dev.pokegame.battle.BattleEvent.WeatherChanged
import dev.pokegame.pokedex.Move
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Turns a weather or a terrain lasts, counted at the end of each one */
private const val FIELD_TURNS = 5

/** The same with the item that makes it last longer */
internal const val LONG_FIELD_TURNS = 8
private const val SANDSTORM_DAMAGE = 16
private const val HAIL_DAMAGE = 16
private const val GRASSY_HEAL = 16

/** The extreme ones last while somebody with [source] is out */
@Serializable
enum class Weather(val source: String? = null) {
    @SerialName("rain")
    RAIN,

    @SerialName("sun")
    SUN,

    @SerialName("sandstorm")
    SANDSTORM,

    @SerialName("snow")
    SNOW,

    @SerialName("hail")
    HAIL,

    @SerialName("heavyRain")
    HEAVY_RAIN("primordial-sea"),

    @SerialName("extremeSun")
    EXTREME_SUN("desolate-land"),

    @SerialName("strongWinds")
    STRONG_WINDS("delta-stream"),
    ;

    val extreme: Boolean get() = source != null
    val rainy: Boolean get() = this == RAIN || this == HEAVY_RAIN
    val sunny: Boolean get() = this == SUN || this == EXTREME_SUN
}

@Serializable
enum class Terrain {
    @SerialName("electric")
    ELECTRIC,

    @SerialName("grassy")
    GRASSY,

    @SerialName("misty")
    MISTY,

    @SerialName("psychic")
    PSYCHIC,
}

/**
 * [turns] are those left, none for the extreme weathers. [extendedBy] is the side that makes it last
 * longer with an item that the other person had not seen, see [turnsSeen]
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class WeatherState(
    val id: Weather,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val turns: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val extendedBy: SideId? = null,
)

/** As in [WeatherState] */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class TerrainState(
    val id: Terrain,
    val turns: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val extendedBy: SideId? = null,
)

/**
 * The turns the player is told are left when the [left] ones there really are would give away an item of
 * the other side: the usual ones, until they are over and it goes on
 */
internal fun turnsSeen(left: Int, extendedBy: SideId?): Int {
    val extra = LONG_FIELD_TURNS - FIELD_TURNS
    return if (extendedBy == SideId.RIVAL && left > extra) left - extra else left
}

/** As the player is told of it */
internal fun WeatherState.seen() = copy(turns = turns?.let { turnsSeen(it, extendedBy) }, extendedBy = null)

internal fun TerrainState.seen() = copy(turns = turnsSeen(turns, extendedBy), extendedBy = null)

/** The same events, as the player is told of them */
internal fun List<BattleEvent>.asSeen(): List<BattleEvent> = withSeenTurns().withIllusions()

/** With the turns the player is told of */
private fun List<BattleEvent>.withSeenTurns(): List<BattleEvent> = map {
    when (it) {
        is WeatherChanged -> it.copy(turns = it.turns?.let { left -> turnsSeen(left, it.extendedBy) }, extendedBy = null)
        is TerrainChanged -> it.copy(turns = it.turns?.let { left -> turnsSeen(left, it.extendedBy) }, extendedBy = null)
        else -> it
    }
}

@Serializable
enum class FieldPhase {
    @SerialName("start")
    START,

    /** At the end of a turn it goes on */
    @SerialName("turn")
    TURN,

    @SerialName("end")
    END,
}

/** The weather and terrain whose effects count right now */
data class Conditions(
    val weather: Weather? = null,
    val terrain: Terrain? = null,
    /** Defense and Special Defense are swapped */
    val wonderRoom: Boolean = false,
    /** Plasma Fists or Ion Deluge have made Electric the Normal moves of this turn */
    val ionized: Boolean = false,
    /** Mud Sport weakens the Electric moves, and Water Sport those of Fire */
    val muddy: Boolean = false,
    val soaked: Boolean = false,
)

/** Abilities that leave the weather there, without its effects */
private val CALMING = setOf("cloud-nine", "air-lock")

/** The weather only counts while nobody calms it */
fun BattleState.conditions(): Conditions {
    val calm = SideId.entries.any { side -> team(side).current.let { !it.fainted && it.ability in CALMING } }
    return Conditions(
        weather?.id?.takeUnless { calm },
        terrain?.id,
        Room.WONDER_ROOM in rooms,
        ionized,
        Room.MUD_SPORT in rooms,
        Room.WATER_SPORT in rooms,
    )
}

internal val BattleTurn.conditions: Conditions get() = state.conditions()

/** A move or Gravity do not let it stay in the air */
internal val Combatant.pulledDown: Boolean
    get() = Volatile.GROUNDED in volatiles || Volatile.HEAVY in volatiles || rooted

/** Neither its type nor its ability keep it in the air */
internal val Combatant.broughtDown: Boolean get() = pulledDown || carries(IRON_BALL)

/** Magnet Rise, or a Telekinesis, keeps it out of reach of the Ground moves */
internal val Combatant.floating: Boolean get() = (levitating > 0 || lifted > 0) && !broughtDown

/** Whether terrains reach it */
internal val Combatant.grounded: Boolean
    get() = broughtDown || ("flying" !in types && ability != "levitate" && levitating == 0 && lifted == 0 && !ballooned)

/** Whether a move against [target] fails because of the weather or the terrain, or for want of one */
internal fun Conditions.stops(move: Move, target: Combatant): Boolean {
    val damaging = move.damageClass != "status"
    val drowned = damaging && weather == Weather.HEAVY_RAIN && move.type == "fire"
    val evaporated = damaging && weather == Weather.EXTREME_SUN && move.type == "water"
    val blocked = terrain == Terrain.PSYCHIC && move.priority > 0 && target.grounded
    return drowned || evaporated || blocked || (move.id == STEEL_ROLLER && terrain == null)
}

/** Whether the weather or the terrain keeps [status] off [target] */
internal fun Conditions.prevents(status: Status, target: Combatant): Boolean {
    if (status == Status.FREEZE && over(target)?.sunny == true) return true
    if (!target.grounded) return false
    return terrain == Terrain.MISTY || (terrain == Terrain.ELECTRIC && status == Status.SLEEP)
}

private val WEATHER_MOVES = mapOf(
    "rain-dance" to Weather.RAIN,
    "sunny-day" to Weather.SUN,
    "sandstorm" to Weather.SANDSTORM,
    "snowscape" to Weather.SNOW,
    "hail" to Weather.HAIL,
)

private val TERRAIN_MOVES = mapOf(
    "electric-terrain" to Terrain.ELECTRIC,
    "grassy-terrain" to Terrain.GRASSY,
    "misty-terrain" to Terrain.MISTY,
    "psychic-terrain" to Terrain.PSYCHIC,
)

internal fun isFieldMove(move: Move): Boolean = move.id in WEATHER_MOVES || move.id in TERRAIN_MOVES

/** False when what the move brings cannot be set */
internal fun BattleTurn.useFieldMove(side: SideId, move: Move): Boolean =
    WEATHER_MOVES[move.id]?.let { setWeather(it, side) } ?: setTerrain(TERRAIN_MOVES.getValue(move.id), side)

/** Only an extreme weather takes the place of another one */
internal fun BattleTurn.canSet(weather: Weather): Boolean {
    val current = state.weather?.id ?: return true
    return current != weather && (weather.extreme || !current.extreme)
}

/** Whether what [side] brings lasts more [turns] than usual because of an item the other person has not seen */
internal fun BattleTurn.extendsUnseen(side: SideId, turns: Int): Boolean =
    (state.rules.versus || side == SideId.RIVAL) && turns > FIELD_TURNS && !active(side).itemSeen

/** [side] brings it, with what it holds to make it last longer */
internal fun BattleTurn.setWeather(weather: Weather, side: SideId): Boolean {
    if (!canSet(weather)) return false
    val turns = if (weather.extreme) null else weatherTurns(side, weather, FIELD_TURNS)
    val extendedBy = side.takeIf { turns != null && extendsUnseen(side, turns) }
    state = state.copy(weather = WeatherState(weather, turns, extendedBy))
    emit(WeatherChanged(FieldPhase.START, weather, turns, extendedBy))
    settleForms()
    return true
}

internal fun BattleTurn.setTerrain(terrain: Terrain, side: SideId): Boolean {
    if (state.terrain?.id == terrain) return false
    val turns = terrainTurns(side, FIELD_TURNS)
    val extendedBy = side.takeIf { extendsUnseen(side, turns) }
    state = state.copy(terrain = TerrainState(terrain, turns, extendedBy))
    emit(TerrainChanged(FieldPhase.START, terrain, turns, extendedBy))
    return true
}

/** Ends an extreme weather once nobody out has its ability, not counting the one of [leaving] */
internal fun BattleTurn.settleWeather(leaving: SideId? = null) {
    val weather = state.weather?.id ?: return
    val source = weather.source ?: return
    val held = SideId.entries.any { it != leaving && !active(it).fainted && active(it).ability == source }
    if (!held) endWeather(weather)
}

private fun BattleTurn.endWeather(weather: Weather) {
    state = state.copy(weather = null)
    emit(WeatherChanged(FieldPhase.END, weather))
    settleForms()
}

internal fun BattleTurn.countWeather() {
    val current = state.weather ?: return
    val left = current.turns?.minus(1)
    if (left == 0) {
        endWeather(current.id)
        return
    }
    state = state.copy(weather = current.copy(turns = left))
    emit(WeatherChanged(FieldPhase.TURN, current.id, left, current.extendedBy))
}

/** A move takes away the terrain, if there is any */
internal fun BattleTurn.clearTerrain() {
    val current = state.terrain ?: return
    state = state.copy(terrain = null)
    emit(TerrainChanged(FieldPhase.END, current.id))
}

internal fun BattleTurn.countTerrain() {
    val current = state.terrain ?: return
    val left = current.turns - 1
    if (left == 0) {
        clearTerrain()
        return
    }
    state = state.copy(terrain = current.copy(turns = left))
    emit(TerrainChanged(FieldPhase.TURN, current.id, left, current.extendedBy))
}

private val SANDPROOF_TYPES = setOf("rock", "ground", "steel")
private val SANDPROOF_ABILITIES = setOf("sand-veil", "sand-rush", "sand-force", "overcoat")

/** What the weather, and the abilities that live off it, do at the end of a turn */
internal fun BattleTurn.weatherResidual(side: SideId) {
    val target = active(side)
    val weather = conditions.weather
    if (target.fainted || weather == null) return
    val sheltered = target.types.any { it in SANDPROOF_TYPES } || target.ability in SANDPROOF_ABILITIES ||
        target.goggled
    if (weather == Weather.SANDSTORM && !sheltered && !buried(target)) {
        hurt(side, maxOf(target.stats.hp / SANDSTORM_DAMAGE, 1), DamageSource.SANDSTORM)
    }
    if (weather == Weather.HAIL && !target.hailproof && !buried(target)) {
        hurt(side, maxOf(target.stats.hp / HAIL_DAMAGE, 1), DamageSource.HAIL)
    }
    conditions.over(target)?.let { weatherAbility(side, it) }
}

internal fun BattleTurn.grassyHeal(side: SideId) {
    val target = active(side)
    if (conditions.terrain != Terrain.GRASSY || !target.grounded || hidden(target)) return
    heal(side, maxOf(target.stats.hp / GRASSY_HEAL, 1), HealSource.GRASSY_TERRAIN)
}
