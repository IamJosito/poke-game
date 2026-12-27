package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatChange
import kotlinx.serialization.Serializable

internal const val ICE_BALL = "ice-ball"
internal const val BODY_PRESS = "body-press"
internal const val FOUL_PLAY = "foul-play"
internal const val FACADE = "facade"
internal const val HYDRO_STEAM = "hydro-steam"
internal const val FLYING_PRESS = "flying-press"
internal const val PSYWAVE = "psywave"
internal const val BURN_UP = "burn-up"
internal const val RAGE = "rage"
internal const val HOLD_BACK = "hold-back"
internal const val SECRET_SWORD = "secret-sword"
private const val TRUMP_CARD = "trump-card"
private const val MAGNITUDE = "magnitude"
private const val BEAT_UP = "beat-up"
private const val FICKLE_BEAM = "fickle-beam"
private const val SHELL_SIDE_ARM = "shell-side-arm"
private const val SECRET_POWER = "secret-power"
private const val WEATHER_BALL = "weather-ball"
private const val TERRAIN_PULSE = "terrain-pulse"
private const val POPULATION_BOMB = "population-bomb"

/** Of a Pokémon that has burnt its own type out. No move is of it, so nothing is strong nor weak against it */
internal const val NO_TYPE = "none"

/** Hoopa Unbound has a number of its own in PokeAPI, as the Hoopa of the Pokédex cannot use its move */
private const val HOOPA_UNBOUND = 10086

/** The only species that can use them, by their number in the National Pokédex */
private val EXCLUSIVE = mapOf("aura-wheel" to 877, "dark-void" to 491, "hyperspace-fury" to HOOPA_UNBOUND)

/** They are twice as strong when they go before the one in front */
internal val AHEAD = setOf("bolt-beak", "fishious-rend")

/** They are twice as strong right after the other one */
internal val FUSIONS = setOf("fusion-bolt", "fusion-flare")

/** Each hit adds the same power again */
private val GROWING_HITS = setOf("triple-axel", "triple-kick")

/** They look at their accuracy again before each hit */
private val AIMED_EACH_TIME = GROWING_HITS + POPULATION_BOMB

/** They go through the abilities in the way, as a Mold Breaker does */
private val PIERCING = setOf("photon-geyser", "moongeist-beam", "sunsteel-strike")

/** Chance out of 100 that Fickle Beam goes all out */
private const val ALL_OUT_CHANCE = 30

/** Out of 4096, what Collision Course and Electro Drift gain when they are super effective */
private const val DRIVEN = 5461

private const val MAX_PUNISHMENT = 200

/** How likely each magnitude is, out of 100, and its power, from 4 to 10 */
private val MAGNITUDES = listOf(5 to 10, 10 to 30, 20 to 50, 30 to 70, 20 to 90, 10 to 110, 5 to 150)
private const val LOWEST_MAGNITUDE = 4

/** Normalize leaves these with the type they have, as it already depends on something */
private val ABNORMAL = setOf(
    "hidden-power", "judgment", "multi-attack", "natural-gift", "revelation-dance", "techno-blast", TERRAIN_PULSE, WEATHER_BALL,
)

/** Whether the Normalize of who uses [move] does something to it */
internal fun normalizes(move: String?): Boolean = move != null && move != BattleConfig.STRUGGLE && move !in ABNORMAL

/** The one of the two fusion moves that has worked in that [turn] */
@Serializable
data class Fused(val move: String, val turn: Int)

private fun staged(value: Int, stage: Int) = value * (2 + maxOf(stage, 0)) / (2 + maxOf(-stage, 0))

/** Its Attack is higher than its Special Attack, as they have been raised or lowered */
private val Combatant.strikesHarder: Boolean
    get() = staged(stats.attack, stage(Stat.ATTACK)) > staged(stats.specialAttack, stage(Stat.SPECIAL_ATTACK))

private fun Move.physically() = copy(damageClass = "physical")

/** The type and, with it, twice the power Weather Ball has in [weather] */
private fun typeIn(weather: Weather?): String? = when {
    weather == null || weather == Weather.STRONG_WINDS -> null
    weather.sunny -> "fire"
    weather.rainy -> "water"
    weather == Weather.SANDSTORM -> "rock"
    else -> "ice"
}

private fun typeOn(terrain: Terrain?): String? = when (terrain) {
    Terrain.ELECTRIC -> "electric"
    Terrain.GRASSY -> "grass"
    Terrain.MISTY -> "fairy"
    Terrain.PSYCHIC -> "psychic"
    null -> null
}

/** Secret Power does what the place would: with no terrain, that of a building */
private fun Move.on(terrain: Terrain?): Move {
    fun lowers(stat: Stat) = effect.copy(
        category = "damage-lower",
        ailmentChance = 0,
        statChance = effect.ailmentChance,
        statChanges = listOf(StatChange(stat.id, -1)),
    )
    return copy(
        effect = when (terrain) {
            null, Terrain.ELECTRIC -> effect.copy(ailment = "paralysis")
            Terrain.GRASSY -> effect.copy(ailment = "sleep")
            Terrain.MISTY -> lowers(Stat.SPECIAL_ATTACK)
            Terrain.PSYCHIC -> lowers(Stat.SPEED)
        },
    )
}

/** What a Shell Side Arm of each class would do, before anything but the stats and their stages counts */
private fun shellDamages(user: Combatant, target: Combatant, conditions: Conditions): Pair<Int, Int> {
    val (defense, specialDefense) = target.defenses(conditions)
    fun of(attack: Int, against: Int) = (2 * user.pokemon.level / 5 + 2) * 90 * attack / maxOf(against, 1) / 50
    return of(staged(user.stats.attack, user.stage(Stat.ATTACK)), staged(defense, target.stage(Stat.DEFENSE))) to
        of(
            staged(user.stats.specialAttack, user.stage(Stat.SPECIAL_ATTACK)),
            staged(specialDefense, target.stage(Stat.SPECIAL_DEFENSE)),
        )
}

/** [inHandsOf], and also what the weather, the terrain and the stats of the two make of this move */
internal fun Move.usedBy(user: Combatant, target: Combatant, conditions: Conditions): Move = (when (id) {
    WEATHER_BALL -> typeIn(conditions.over(user))?.let { copy(type = it, power = power?.times(2)) }
    TERRAIN_PULSE -> typeOn(conditions.terrain)?.takeIf { user.grounded }?.let { copy(type = it, power = power?.times(2)) }
    "revelation-dance" -> copy(type = user.types.firstOrNull { it != NO_TYPE } ?: NO_TYPE)
    "tera-blast", "photon-geyser" -> takeIf { user.strikesHarder }?.physically()
    SHELL_SIDE_ARM -> shellDamages(user, target, conditions).let { (physical, special) ->
        takeIf { physical > special }?.physically()
    }
    // It would hit everybody in front, which Wide Guard stops
    "expanding-force" -> takeIf { conditions.terrain == Terrain.PSYCHIC && user.grounded }?.copy(target = "all-opponents")
    SECRET_POWER -> on(conditions.terrain)
    "grassy-glide" -> takeIf { conditions.terrain == Terrain.GRASSY && user.grounded }?.copy(priority = priority + 1)
    else -> null
} ?: inHandsOf(user)).let { if (user.ability == NORMALIZE && normalizes(id)) it.copy(type = "normal") else it }.let {
    val charged = (conditions.ionized && it.type == "normal") || Volatile.ELECTRIFIED in user.volatiles
    val hastened = user.rules?.hastens?.invoke(it) ?: 0
    if (charged || hastened != 0) it.copy(type = if (charged) "electric" else it.type, priority = it.priority + hastened) else it
}

/** The move [id] as the active Pokémon of [side] uses it now */
internal fun BattleTurn.wield(side: SideId, id: String): Move {
    val user = active(side)
    val target = active(side.other)
    val move = Pokedex.move(id).usedBy(user, target, conditions)
    // When it would do the same in both ways, chance has it
    if (id == SHELL_SIDE_ARM && shellDamages(user, target, conditions).run { first == second }) {
        return if (random.nextInt(2) == 0) move.physically() else move
    }
    return move
}

/** This one while it uses [move], for what only counts during it */
internal fun Combatant.wielding(move: Move): Combatant {
    val marks = setOfNotNull(
        Volatile.PIERCING.takeIf { move.id in PIERCING },
        Volatile.TOUCHING.takeIf { move.id == SHELL_SIDE_ARM && move.damageClass == "physical" },
    )
    return if (marks.isEmpty()) this else copy(volatiles = volatiles + marks)
}

internal fun Combatant.doneWielding(): Combatant =
    if (volatiles.none { it.passing }) this else copy(volatiles = volatiles.filterNot { it.passing }.toSet())

/** Whether what [user] is keeps [move] from ever working */
internal fun forbidden(move: Move, user: Combatant): Boolean = when (move.id) {
    BURN_UP -> "fire" !in user.types
    DOUBLE_SHOCK -> "electric" !in user.types
    in EXCLUSIVE -> (user.transformed?.pokemonId ?: user.pokemon.pokemonId) != EXCLUSIVE.getValue(move.id)
    else -> false
}

/** Whether nothing of a powder reaches [target] */
internal fun shakesOffPowder(move: Move, target: Combatant): Boolean =
    MoveFlags.has(move.id, "powder") && "grass" in target.types

private fun Combatant.raised(): Int = stages.values.filter { it > 0 }.sum()

/** [most] with all the HP, less and less the fewer it has */
private fun powerByHp(target: Combatant, most: Int): Int {
    val left = 100 * (target.hp * 4096 / target.stats.hp)
    return maxOf((most * left + 2047) / 4096 / 100, 1)
}

/** The power of the moves of this file that have none in the Pokédex, on average for Magnitude; null for the rest */
internal fun powerByNeed(move: Move, user: Combatant, target: Combatant): Int? = when (move.id) {
    "crush-grip", "wring-out" -> powerByHp(target, 120)
    "hard-press" -> powerByHp(target, 100)
    "punishment" -> minOf(60 + 20 * target.raised(), MAX_PUNISHMENT)
    MAGNITUDE -> MAGNITUDES.sumOf { (odds, power) -> odds * power } / 100
    TRUMP_CARD -> trumpPower(user.moves.firstOrNull { it.id == move.id }?.pp?.minus(1))
    BEAT_UP -> user.beatPower
    PRESENT -> USUAL_PRESENT
    else -> null
}

/** By the PP [left] in the move that has made it be used, once this one is paid */
private fun trumpPower(left: Int?): Int = when (left) {
    0 -> 200
    1 -> 80
    2 -> 60
    3 -> 50
    else -> 40
}

/**
 * [power] as the two and the field make it, for those that do not always have the same one. What
 * depends on the turn is apart, in [powerOf], as the rival cannot know it when it chooses
 */
internal fun changedPower(
    move: Move,
    power: Int,
    user: Combatant,
    target: Combatant,
    conditions: Conditions,
    team: Team,
): Int {
    fun doubled(condition: Boolean) = if (condition) power * 2 else power
    fun helped(condition: Boolean) = if (condition) power * 3 / 2 else power
    return when (move.id) {
        "barb-barrage" -> doubled(target.status == Status.POISON || target.status == Status.BAD_POISON)
        "infernal-parade" -> doubled(target.status != null)
        "smelling-salts" -> doubled(target.status == Status.PARALYSIS)
        "wake-up-slap" -> doubled(target.status == Status.SLEEP)
        FACADE -> doubled(user.status != null && user.status != Status.SLEEP)
        "temper-flare" -> doubled(user.lastFailed)
        "rising-voltage" -> doubled(conditions.terrain == Terrain.ELECTRIC && target.grounded)
        "expanding-force" -> helped(conditions.terrain == Terrain.PSYCHIC && user.grounded)
        "misty-explosion" -> helped(conditions.terrain == Terrain.MISTY && user.grounded)
        "psyblade" -> helped(conditions.terrain == Terrain.ELECTRIC)
        "grav-apple" -> helped(Volatile.HEAVY in user.volatiles)
        "collision-course", "electro-drift" ->
            if (multiplierOf(move, user, target, conditions.weather) > 1) power * DRIVEN / 4096 else power
        "dragon-energy", "eruption", "water-spout" -> maxOf(power * user.hp / user.stats.hp, 1)
        "power-trip" -> power * (1 + user.raised())
        "last-respects" -> power * (1 + team.members.sumOf { it.revivals + if (it.fainted) 1 else 0 })
        else -> power
    }
}

/** The power of the hit of this one in a Beat Up, by the Attack of its species */
private val Combatant.beatPower: Int get() = 5 + Pokedex.species(pokemon.pokemonId).baseStats.attack / 10

/** The power of each hit of [move] when they are not all the same; null for the rest */
private fun hitPowers(move: Move, power: Int, team: Team): List<Int>? = when (move.id) {
    in GROWING_HITS -> (1..checkNotNull(move.effect.maxHits)).map { power * it }
    // Those of its team in good health join it
    BEAT_UP -> team.members.filterIndexed { index, member ->
        index == team.active || (!member.fainted && member.status == null)
    }.map { it.beatPower }
    else -> null
}

/** The power, and how likely it is out of 1 that they come to it, of each hit the rival can expect of [move] */
internal fun expectedHits(move: Move, power: Int, team: Team, accuracy: Int): List<Pair<Int, Double>> {
    val powers = hitPowers(move, power, team) ?: List(move.effect.minHits ?: 1) { power }
    if (move.id !in AIMED_EACH_TIME) return powers.map { it to 1.0 }
    var odds = 1.0
    return powers.map { hit -> (hit to odds).also { odds *= accuracy / 100.0 } }
}

/** The power of each hit of [move], in their order; [several] tells how many when they are all the same */
internal fun BattleTurn.powersOf(side: SideId, move: Move, boost: Double, several: () -> Int): List<Int> {
    val powers = hitPowers(move, move.power ?: 0, state.team(side))
    if (powers != null) return powers.map { powerOf(side, move.copy(power = it), boost) }
    val used = when (move.id) {
        MAGNITUDE -> {
            var roll = random.nextInt(100)
            val index = MAGNITUDES.indexOfFirst { (odds, _) -> (roll < odds).also { roll -= odds } }
            emit(BattleEvent.Message(MessageKey.MAGNITUDE, side, amount = LOWEST_MAGNITUDE + index))
            move.copy(power = MAGNITUDES[index].second)
        }
        FICKLE_BEAM -> if (chance(ALL_OUT_CHANCE)) {
            message(MessageKey.ALL_OUT, side)
            move.copy(power = move.power?.times(2))
        } else {
            move
        }
        // Called by another one, it is the PP of that one that count
        TRUMP_CARD -> active(side).let { user ->
            move.copy(power = trumpPower(user.moves.firstOrNull { it.id == user.lastMove }?.pp))
        }
        else -> move
    }
    val power = powerOf(side, used, boost)
    return List(several()) { power }
}

/** Whether the next hit of [move] also lands, for those that have to aim each time */
internal fun BattleTurn.aimsAgain(side: SideId, move: Move): Boolean {
    val user = active(side)
    if (move.id !in AIMED_EACH_TIME || user.ability == "skill-link" || user.carries("loaded-dice")) return true
    val accuracy = hitChance(move, user, active(side.other), conditions, late = hasActed(side.other)) ?: return true
    return chance(accuracy)
}

/** Whoever has just used Rage gets angrier with each hit it takes until it does something else */
internal fun BattleTurn.enrage(side: SideId) {
    val target = active(side)
    if (Volatile.RAGING !in target.volatiles || !target.canRaise(Stat.ATTACK) || target.fainted) return
    message(MessageKey.RAGING, side)
    boost(side, listOf(Stat.ATTACK to 1), side)
}

/** The flames of [side] go out, and it loses its Fire type with them; or the same with its electricity */
internal fun BattleTurn.burnOut(side: SideId, type: String = "fire", told: MessageKey = MessageKey.BURNT_OUT) {
    if (active(side).fainted) return
    update(side) { user ->
        user.retyped(user.ownTypes.map { if (it == type) NO_TYPE else it })
    }
    message(told, side)
}

/** Damp stops them, besides Explosion and Self-Destruct */
private val DAMPED = setOf("mind-blown", "misty-explosion")

/** Whether there is no use at all in the rival using [move] now, for the rules of this file */
internal fun pointlessNow(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return forbidden(move, self) || pointlessByTime(state, move) ||
        (move.id in DAMPED && (self.ability == "damp" || foe.abilityAgainst(self) == "damp")) || (move.damageClass == "status" && shakesOffPowder(move, foe)) ||
        // It would only make the foe stronger
        move.id == "decorate"
}
