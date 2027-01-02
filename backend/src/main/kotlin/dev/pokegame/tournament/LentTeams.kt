package dev.pokegame.tournament

import dev.pokegame.battle.BattleConfig
import dev.pokegame.battle.Difficulty
import dev.pokegame.battle.UNSTEADY
import dev.pokegame.battle.equipped
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonDetails
import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import kotlin.math.abs
import kotlin.random.Random

/** The level of every Pokémon of the tournament */
const val TOURNAMENT_LEVEL = 50

/** The least the base stats of a species add up to, so nobody gets one that cannot keep up with the rest */
private const val MIN_TOTAL = 440

/** Abilities that are a burden to who has them */
private val BURDENS = setOf("truant", "slow-start", "defeatist", "klutz", "stall", "normalize")

/** Attack and Special Attack nearer than this may be used either way */
private const val EVEN_ATTACKS = 10

private const val MOVES = 4

/** A move this good, out of 100 of the best one of its type, may be the one it knows */
private const val GOOD_ENOUGH = 80

/** The least power, counting how often it hits, of an attack of a type that is not of its user */
private const val WORTH_KNOWING = 50

/** They pay money, which the tournament does by its own table, or do nothing in it */
private val OUT_OF_PLACE = setOf("pay-day", "make-it-rain", "synchronoise", "hold-back", "false-swipe")

/** Attacks that cost a turn, the user or more than they are worth, or only work now and then */
private val AWKWARD = UNSTEADY + OUT_OF_PLACE + BattleConfig.CHARGING.keys + BattleConfig.RECHARGING +
    BattleConfig.SELF_FAINTING + BattleConfig.COSTLY + BattleConfig.RAMPAGES + BattleConfig.ROLLING

private val PHYSICAL_SUPPORT = setOf("swords-dance", "dragon-dance", "bulk-up")
private val SPECIAL_SUPPORT = setOf("nasty-plot", "calm-mind", "quiver-dance")
private val SUPPORT = setOf(
    "recover", "roost", "synthesis", "moonlight", "morning-sun", "slack-off", "soft-boiled", "milk-drink",
    "thunder-wave", "will-o-wisp", "leech-seed", "sleep-powder", "hypnosis", "spore",
)

internal val Species.soundAbilities: List<String>
    get() = abilities.map { it.id }.distinct() - BURDENS

/**
 * Those that may be lent: none legendary, all of them in their last form, with an ability that is no burden and
 * alike enough for the draw not to decide the tournament.
 */
internal val LENT_SPECIES: List<Species> by lazy {
    Pokedex.species.filter {
        !it.legendary && !it.evolves && Pokedex.minLevel(it.id) <= TOURNAMENT_LEVEL &&
            it.baseStats.total >= MIN_TOTAL && it.soundAbilities.isNotEmpty()
    }
}

/** Six different Pokémon at random, made in the same way whoever they are for: the player or a rival */
fun lentTeam(random: Random): List<NewPokemon> {
    val team = LENT_SPECIES.shuffled(random).take(BattleConfig.TEAM_SIZE).map { lentPokemon(it, TOURNAMENT_LEVEL, random) }
    return equipped(team, Difficulty.VERY_HARD, wild = false, random)
}

/**
 * One that attacks with its better stat, with the nature and the moves for it; no attack it is given has more than
 * [maxPower].
 */
internal fun lentPokemon(species: Species, level: Int, random: Random, maxPower: Int = Int.MAX_VALUE): NewPokemon {
    val (attack, special) = species.baseStats.run { attack to specialAttack }
    val physical = if (abs(attack - special) < EVEN_ATTACKS) random.nextBoolean() else attack > special
    val (used, unused) = if (physical) "attack" to "specialAttack" else "specialAttack" to "attack"
    val nature = Pokedex.natures.filter { it.decreased == unused && (it.increased == used || it.increased == "speed") }
        .random(random)
    val details = PokemonDetails(
        nature = nature.id,
        ability = species.soundAbilities.random(random),
        moves = lentMoves(species, level, physical, maxPower, random),
    )
    return newPokemon(species.id, false, level, random, details)
}

/** Its power, counting how often it hits and how many times */
private val Move.worth: Double
    get() {
        val hits = effect.minHits?.let { (it + (effect.maxHits ?: it)) / 2.0 } ?: 1.0
        return (power ?: 0) * hits * (accuracy ?: 100) / 100
    }

private fun List<Move>.goodOne(random: Random): Move {
    val best = maxOf { it.worth }
    return filter { it.worth * 100 >= best * GOOD_ENOUGH }.random(random)
}

/**
 * Four of the moves it can be taught: an attack of each one of its types, others of different types and, half of
 * the times, one that helps it.
 */
private fun lentMoves(species: Species, level: Int, physical: Boolean, maxPower: Int, random: Random): List<String> {
    val known = Pokedex.learnableMoves(species.id, level).sorted().map(Pokedex::move)
    val attacks = known.filter { it.damageClass != "status" && it.power != null && it.power <= maxPower && it.id !in AWKWARD }
    val (own, other) = attacks.partition { (it.damageClass == "physical") == physical }
    fun byType(moves: List<Move>) = moves.groupBy { it.type }.values.map { it.goodOne(random) }.shuffled(random)
    val (stab, rest) = byType(own).partition { it.type in species.types }
    // Nothing is weak against Normal, so it is of no use to who is of another type
    val coverage = rest.filter { it.type != "normal" && it.worth >= WORTH_KNOWING }
    val support = (SUPPORT + if (physical) PHYSICAL_SUPPORT else SPECIAL_SUPPORT)
        .filter { id -> known.any { it.id == id } }
    val help = if (random.nextBoolean()) support.randomOrNull(random) else null

    val chosen = (stab + coverage).map { it.id }.take(if (help == null) MOVES else MOVES - 1) + listOfNotNull(help)
    // Those that learn few of their own kind
    val spare = byType(other).sortedByDescending { it.type in species.types }.map { it.id } +
        Pokedex.movesAt(species.id, level)
    return (chosen + spare).distinct().take(MOVES)
}
