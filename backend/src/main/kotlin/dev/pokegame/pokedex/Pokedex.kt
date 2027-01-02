package dev.pokegame.pokedex

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** A value for each of the six stats: base stats, stat points or computed stats. */
@Serializable
data class StatBlock(
    val hp: Int = 0,
    val attack: Int = 0,
    val defense: Int = 0,
    val specialAttack: Int = 0,
    val specialDefense: Int = 0,
    val speed: Int = 0,
) {
    val total: Int get() = hp + attack + defense + specialAttack + specialDefense + speed
}

/** A text in the two languages of the app; null when PokeAPI has none. */
@Serializable
data class LocalizedText(val es: String?, val en: String?)

/**
 * How a species evolves from [from]: by `level` at [level], by `happiness`, by `trade`, by going up a level in
 * a `condition` this game has not (a place, a move, an item, who is in the team...) or in any `other` way, such
 * as with a stone. Murkrow, which asks for one, is with those of a condition. What
 * comes by `shed`, Shedinja, is no evolution: it is left behind when [from] becomes something else.
 */
@Serializable
data class Evolution(val from: Int, val trigger: String, val level: Int? = null)

/** What makes a Pokémon evolve in the game */
const val EVOLVES_BY_LEVEL = "level"
const val EVOLVES_BY_HAPPINESS = "happiness"
const val EVOLVES_BY_TRADE = "trade"
const val EVOLVES_BY_CONDITION = "condition"
const val LEFT_BY_SHEDDING = "shed"

@Serializable
data class SpeciesAbility(val id: String, val hidden: Boolean)

/** A move learnt at [level]; 0 is one learnt on evolving. */
@Serializable
data class LearnedMove(val id: String, val level: Int)

/**
 * Every move a species learns in some main game, each one only in the way that allows it before: by
 * [level], with the one it asks for (0 on evolving), or by TM ([machine]), [tutor] or [egg], which
 * ask for none. The egg moves are also those of what it evolves from, babies of later games included.
 */
@Serializable
private data class LearnableMoves(
    val id: Int,
    val level: Map<String, Int>,
    val machine: List<String>,
    val tutor: List<String>,
    val egg: List<String>,
)

/** A species of the game. [genderRate] is the eighths that are female, -1 without gender. */
@Serializable
data class Species(
    val id: Int,
    val name: String,
    val types: List<String>,
    val baseStats: StatBlock,
    val captureRate: Int,
    /** Legendary or mythical */
    val legendary: Boolean = false,
    /** Those that hatch from an egg and evolve sooner than the rest */
    val baby: Boolean = false,
    val baseExperience: Int,
    /** In hectograms */
    val weight: Int,
    val genderRate: Int,
    val growthRate: String,
    /** Those it shares with the species it can breed with; `no-eggs` for those that breed with none */
    val eggGroups: List<String>,
    /** The cycles its egg takes to hatch in the official games */
    val hatchCounter: Int,
    val evolution: Evolution? = null,
    /** In some official game, also into a species that is not in this one */
    val evolves: Boolean = false,
    val abilities: List<SpeciesAbility>,
    val learnsetGame: String,
    /** By level in that game, in the order they are learnt: those of a Pokémon just generated */
    val moves: List<LearnedMove>,
)

@Serializable
data class StatChange(val stat: String, val change: Int)

/** What a move does besides its damage, as PokeAPI tells it; chances are out of 100 */
@Serializable
data class MoveEffect(
    val category: String = "damage",
    val ailment: String? = null,
    val ailmentChance: Int = 0,
    val critRate: Int = 0,
    val minHits: Int? = null,
    val maxHits: Int? = null,
    /** Percent of the damage healed, or lost to recoil when negative */
    val drain: Int = 0,
    /** Percent of the maximum HP healed */
    val healing: Int = 0,
    val flinchChance: Int = 0,
    val statChance: Int = 0,
    val statChanges: List<StatChange> = emptyList(),
)

@Serializable
data class Move(
    val id: String,
    val name: LocalizedText,
    val type: String,
    val damageClass: String,
    val power: Int? = null,
    val accuracy: Int? = null,
    val pp: Int,
    val priority: Int = 0,
    val target: String = "selected-pokemon",
    val effect: MoveEffect = MoveEffect(),
    /** PokeAPI does not tell its [effect], so it stays disabled until `scripts/move-effects.json` does */
    val effectMissing: Boolean = false,
    val description: LocalizedText,
)

@Serializable
data class Ability(
    val id: String,
    val name: LocalizedText,
    val description: LocalizedText,
    val effect: LocalizedText,
)

/** [increased] and [decreased] name a stat of [StatBlock], both null for a neutral nature. */
@Serializable
data class Nature(val id: String, val name: LocalizedText, val increased: String? = null, val decreased: String? = null)

@Serializable
private data class PokedexData(
    val species: List<Species>,
    val moves: List<Move>,
    val abilities: List<Ability>,
    val natures: List<Nature>,
    /** The total experience of each level, from level 1 on, of each curve */
    val growthRates: Map<String, List<Int>>,
)

/** The lowest level a wild Pokémon may have */
const val MIN_WILD_LEVEL = 2

const val MAX_LEVEL = 100

/** The level of one that hatches from an egg, below those of the wild ones */
const val HATCH_LEVEL = 1

/** Levels an evolution by happiness, or by a condition, needs on top of the lowest one of the species before */
private const val EVOLUTION_LEVELS = 10

/** The lowest level of those evolutions, unless they are of a baby */
private const val GROWN_EVOLUTION_MIN_LEVEL = 25

/** The lowest level of a species evolving with a stone or a trade */
private const val OTHER_EVOLUTION_MIN_LEVEL = 30

private const val IVS = 31

/**
 * What the game knows about its species, taken from PokeAPI by `scripts/pokedex-data.mjs` and kept in
 * memory. How many there are is only written in `scripts/species-limit.json`.
 */
object Pokedex {
    private val data: PokedexData = checkNotNull(Pokedex::class.java.getResourceAsStream("/pokedex/pokedex.json")) {
        "pokedex.json is missing"
    }.use { Json.decodeFromString(it.readBytes().decodeToString()) }

    /** Moves the battles cannot play, which nobody learns: `disabled-moves.json` */
    val disabledMoves: Set<String> = checkNotNull(Pokedex::class.java.getResourceAsStream("/pokedex/disabled-moves.json")) {
        "disabled-moves.json is missing"
    }.use { Json.decodeFromString<Set<String>>(it.readBytes().decodeToString()) }

    private val learnable: Map<Int, LearnableMoves> =
        checkNotNull(Pokedex::class.java.getResourceAsStream("/pokedex/learnable-moves.json")) {
            "learnable-moves.json is missing"
        }.use { Json.decodeFromString<List<LearnableMoves>>(it.readBytes().decodeToString()) }.associateBy { it.id }

    val species: List<Species> = data.species
    val natures: List<Nature> = data.natures
    private val speciesById = data.species.associateBy { it.id }
    private val evolutions = data.species.filter { it.evolution != null }.groupBy { it.evolution!!.from }
    private val moves = data.moves.associateBy { it.id }
    val moveIds: Set<String> = moves.keys
    private val abilities = data.abilities.associateBy { it.id }
    private val naturesById = data.natures.associateBy { it.id }

    /** Whether the game has that species: from the first one of the National Pokédex to the last one turned on */
    fun has(id: Int): Boolean = id in speciesById

    fun species(id: Int): Species = speciesById.getValue(id)

    fun move(id: String): Move = moves.getValue(id)

    fun ability(id: String): Ability = abilities.getValue(id)

    /** The species of the game that [id] evolves into, in any way: those not turned on yet are not here */
    fun evolutionsOf(id: Int): List<Species> = evolutions[id].orEmpty()

    /**
     * Those that [id] evolves into on going up to [level]. The game keeps no happiness and has none
     * of the other conditions, so who evolves by them does so at the level of [grownFrom].
     */
    fun evolutionsAt(id: Int, level: Int): List<Species> = evolutionsOf(id).filter {
        val evolution = checkNotNull(it.evolution)
        val needed = when (evolution.trigger) {
            EVOLVES_BY_LEVEL -> checkNotNull(evolution.level)
            EVOLVES_BY_HAPPINESS, EVOLVES_BY_CONDITION -> grownFrom(id)
            else -> return@filter false
        }
        level >= needed
    }

    /** The level [id] evolves at by happiness or a condition: [EVOLUTION_LEVELS] above its lowest one, and only a baby before [GROWN_EVOLUTION_MIN_LEVEL] */
    private fun grownFrom(id: Int): Int {
        val level = minLevel(id) + EVOLUTION_LEVELS
        return if (species(id).baby) level else maxOf(level, GROWN_EVOLUTION_MIN_LEVEL)
    }

    /** What [id] leaves behind when it evolves, as Nincada does with Shedinja, or null */
    fun shedBy(id: Int): Species? = evolutionsOf(id).find { it.evolution?.trigger == LEFT_BY_SHEDDING }

    /**
     * The lowest level a species can be met or given at: the one its evolution needs, or
     * [MIN_WILD_LEVEL] for one that does not evolve from another of the game. Neither does the evolution count
     * when it is from a baby that came in a later generation, like that of Pichu into Pikachu: its number is
     * then higher, and the species keeps the level it had before the baby.
     */
    fun minLevel(id: Int): Int {
        val evolution = species(id).evolution?.takeIf { it.from < id } ?: return MIN_WILD_LEVEL
        val before = minLevel(evolution.from)
        return when (evolution.trigger) {
            EVOLVES_BY_LEVEL -> maxOf(before, checkNotNull(evolution.level))
            EVOLVES_BY_HAPPINESS, EVOLVES_BY_CONDITION -> grownFrom(evolution.from)
            else -> maxOf(before + EVOLUTION_LEVELS, OTHER_EVOLUTION_MIN_LEVEL)
        }
    }

    /** The last four moves a species has learnt by [level], in the order it learnt them. */
    fun movesAt(id: Int, level: Int): List<String> {
        val evolvedAt = minLevel(id)
        return species(id).moves
            .map { if (it.level == 0) it.copy(level = evolvedAt) else it }
            .filter { it.level <= level && it.id !in disabledMoves }
            .sortedBy { it.level }
            .asReversed()
            .map { it.id }
            .distinct()
            .take(4)
            .reversed()
    }

    /** Every move that can be taught to a species at [level], whatever the way it learns it. */
    fun learnableMoves(id: Int, level: Int): Set<String> {
        val moves = learnable.getValue(id)
        return moves.level.filterValues { it <= level }.keys + moves.machine + moves.tutor + moves.egg - disabledMoves
    }

    /** The moves a species may be born knowing when a parent knows them */
    fun eggMoves(id: Int): Set<String> = learnable.getValue(id).egg.toSet() - disabledMoves

    /** The total experience of each level of a curve, from level 1 on */
    fun growthRate(name: String): List<Int> = data.growthRates.getValue(name)

    fun experienceTotals(id: Int): List<Int> = growthRate(species(id).growthRate)

    /** The level, and the experience inside it, of one that gains [gained] from where it is. */
    fun levelAfter(id: Int, level: Int, experience: Int, gained: Int): Pair<Int, Int> {
        val totals = experienceTotals(id)
        val total = totals[level - 1] + experience + gained
        var reached = level
        while (reached < MAX_LEVEL && total >= totals[reached]) reached++
        return reached to if (reached >= MAX_LEVEL) 0 else total - totals[reached - 1]
    }

    /** Experience still needed to leave [level] having [experience] in it; 0 at the last level. */
    fun experienceToNext(id: Int, level: Int, experience: Int): Int {
        if (level >= MAX_LEVEL) {
            return 0
        }
        val totals = experienceTotals(id)
        return (totals[level] - totals[level - 1] - experience).coerceAtLeast(0)
    }

    /** The stats at [level] with every IV at 31, as Pokémon Champions works them out. */
    fun stats(id: Int, level: Int, natureId: String, points: StatBlock): StatBlock =
        stats(species(id).baseStats, level, natureId, points)

    /** The same of one whose base stats are [base], as those of a form may not be the ones of its species */
    fun stats(base: StatBlock, level: Int, natureId: String, points: StatBlock): StatBlock {
        val nature = naturesById.getValue(natureId)
        fun scaled(value: Int) = (2 * value + IVS) * level / 100
        // In tenths, so 1.1 and 0.9 are rounded down without the errors of decimals
        fun other(stat: String, value: Int, given: Int): Int {
            val tenths = when (stat) {
                nature.increased -> 11
                nature.decreased -> 9
                else -> 10
            }
            return (scaled(value) + 5 + given) * tenths / 10
        }
        return StatBlock(
            // Shedinja, the only one with 1, has a single HP whatever its level and its points
            hp = if (base.hp == 1) 1 else scaled(base.hp) + level + 10 + points.hp,
            attack = other("attack", base.attack, points.attack),
            defense = other("defense", base.defense, points.defense),
            specialAttack = other("specialAttack", base.specialAttack, points.specialAttack),
            specialDefense = other("specialDefense", base.specialDefense, points.specialDefense),
            speed = other("speed", base.speed, points.speed),
        )
    }
}
