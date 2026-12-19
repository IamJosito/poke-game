package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class SideId {
    PLAYER,
    RIVAL,
    ;

    val other: SideId get() = if (this == PLAYER) RIVAL else PLAYER
}

/** [CONFUSION] is kept apart from the others, as it goes on top of any of them */
@Serializable
enum class Status { BURN, PARALYSIS, SLEEP, POISON, BAD_POISON, FREEZE, CONFUSION }

/** The stats a move may raise or lower, named as in PokeAPI */
@Serializable
enum class Stat(val id: String) {
    ATTACK("attack"),
    DEFENSE("defense"),
    SPECIAL_ATTACK("specialAttack"),
    SPECIAL_DEFENSE("specialDefense"),
    SPEED("speed"),
    ACCURACY("accuracy"),
    EVASION("evasion"),
}

@Serializable
data class BattleMove(val id: String, val pp: Int, val maxPp: Int)

/** A Pokémon in a battle. [pokemon] is the copy as it is now: level, experience and species. */
@Serializable
data class Combatant(
    val pokemon: NewPokemon,
    val stats: StatBlock,
    val hp: Int,
    val moves: List<BattleMove>,
    val status: Status? = null,
    /** Turns left asleep, or turns badly poisoned */
    val statusTurns: Int = 0,
    /** Turns left confused; 0 when it is not */
    val confusion: Int = 0,
    val stages: Map<Stat, Int> = emptyMap(),
) {
    val types: List<String> get() = Pokedex.species(pokemon.pokemonId).types
    val fainted: Boolean get() = hp <= 0

    fun stage(stat: Stat): Int = stages[stat] ?: 0

    /** Without anything that only lasts while it is out */
    fun recalled(): Combatant = copy(
        confusion = 0,
        stages = emptyMap(),
        statusTurns = if (status == Status.BAD_POISON) 0 else statusTurns,
    )
}

/** A Pokémon ready to fight, with its HP and PP full and without the moves the battles cannot play */
fun combatant(pokemon: NewPokemon): Combatant {
    val moves = pokemon.moves.filter { it !in Pokedex.disabledMoves }
        .ifEmpty { Pokedex.movesAt(pokemon.pokemonId, pokemon.level) }
    val stats = Pokedex.stats(pokemon.pokemonId, pokemon.level, pokemon.nature, pokemon.points)
    return Combatant(pokemon, stats, stats.hp, moves.map { BattleMove(it, Pokedex.move(it).pp, Pokedex.move(it).pp) })
}

@Serializable
data class Team(val members: List<Combatant>, val active: Int = 0) {
    val current: Combatant get() = members[active]
    val beaten: Boolean get() = members.all { it.fainted }

    /** The members that may come out instead of the one fighting */
    val bench: List<Int> get() = members.indices.filter { it != active && !members[it].fainted }

    fun with(combatant: Combatant): Team =
        copy(members = members.mapIndexed { index, member -> if (index == active) combatant else member })
}

/** What multiplies the experience besides the formula: trade, lucky egg, not evolving, friendship, others */
@Serializable
data class ExperienceMultipliers(
    val trade: Double = 1.0,
    val luckyEgg: Double = 1.0,
    val notEvolving: Double = 1.0,
    val friendship: Double = 1.0,
    val other: Double = 1.0,
) {
    val total: Double get() = trade * luckyEgg * notEvolving * friendship * other
}

@Serializable
data class BattleRules(
    val opponent: OpponentKind,
    val difficulty: Difficulty = Difficulty.NORMAL,
    /** Only trainers pay, so it is null against a wild Pokémon */
    val trainer: TrainerCategory? = null,
    val canFlee: Boolean = false,
    val experience: ExperienceMultipliers = ExperienceMultipliers(),
)

/** [REPLACING] waits for the player to choose who comes out after a fainted one */
@Serializable
enum class Phase { CHOOSING, REPLACING, ENDED }

@Serializable
enum class Outcome { WON, LOST, FLED }

@Serializable
data class BattleState(
    val player: Team,
    val rival: Team,
    val rules: BattleRules,
    val turn: Int = 1,
    val phase: Phase = Phase.CHOOSING,
    val outcome: Outcome? = null,
    /** Members of the player that went up a level, and so may evolve at the end */
    val levelledUp: Set<Int> = emptySet(),
) {
    fun team(side: SideId): Team = if (side == SideId.PLAYER) player else rival
}

/** What one side does in a turn */
@Serializable
sealed interface Action {
    @Serializable
    @SerialName("move")
    data class UseMove(val move: String) : Action

    @Serializable
    @SerialName("switch")
    data class Switch(val index: Int) : Action

    @Serializable
    @SerialName("flee")
    data object Flee : Action
}
