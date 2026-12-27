package dev.pokegame.tournament

import dev.pokegame.battle.TrainerCategory
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.math.exp
import kotlin.random.Random
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Who plays it, with the player */
const val ENTRANTS = 16

/** From the round of 16 to the final */
const val ROUNDS = 4

/** The place of the player in the bracket. The rest are drawn, so any other one would be the same */
const val PLAYER = 0

/**
 * How much luck there is in the battles nobody plays: a team whose base stats add up to this many more than those of
 * the other one wins about 3 of every 4.
 */
private const val LUCK = 100.0

/**
 * What winning it pays: [money], and [reputation] the first time or [repeatReputation] the next ones. The rare item
 * is one the user does not have, and with none left it is [moneyWithoutRares].
 */
@Serializable
data class ChampionPrize(val money: Int, val reputation: Int, val repeatReputation: Int, val moneyWithoutRares: Int)

/** The money of each one of the [rounds] before the final, and what the final pays by winning it */
@Serializable
data class TournamentRewards(val rounds: List<Int>, val win: ChampionPrize)

@Serializable
private data class TournamentData(
    val rewards: TournamentRewards,
    val trainers: List<TrainerCategory>,
    val men: List<String>,
    val women: List<String>,
)

/**
 * One of the 16, with the Pokémon lent for the whole tournament. The player has neither [name] here, as it is that of
 * the account, nor [category].
 */
@Serializable
data class Entrant(
    val name: String?,
    val category: TrainerCategory?,
    val team: List<NewPokemon>,
    /** Only the class with a man and a woman has any */
    val woman: Boolean = false,
)

/** A battle of the bracket: who fight and who won it, by their index; null when it is not known yet */
@Serializable
data class BracketBattle(val one: Int?, val two: Int?, val winner: Int?)

/**
 * A tournament halfway. In the first round each one of the [entrants] fights the next one, and in the others the
 * winners do in the same way. [winners] are those of each round already played, in that order, and [earned] what was
 * paid for them.
 */
@Serializable
data class TournamentRun(val entrants: List<Entrant>, val winners: List<List<Int>> = emptyList(), val earned: Int = 0) {
    /** The one to play, from 1 to 4 */
    val round: Int get() = winners.size + 1

    /** Who fight in this round, by pairs */
    private val pairs: List<List<Int>> get() = (winners.lastOrNull() ?: entrants.indices.toList()).chunked(2)

    /** The index of who the player fights now */
    val rival: Int get() = pairs.first { PLAYER in it }.first { it != PLAYER }

    /** The four rounds, with what is known of each one */
    val bracket: List<List<BracketBattle>>
        get() = (0 until ROUNDS).map { round ->
            val fighting = if (round == 0) entrants.indices.toList() else winners.getOrNull(round - 1)
            List(ENTRANTS shr (round + 1)) {
                BracketBattle(fighting?.get(2 * it), fighting?.get(2 * it + 1), winners.getOrNull(round)?.get(it))
            }
        }

    fun isOut(index: Int): Boolean = bracket.flatten().any { it.winner != null && it.winner != index && (it.one == index || it.two == index) }

    /** The player has won and was paid [money]: the rest of the round is played without anybody seeing it */
    fun won(money: Int, random: Random): TournamentRun {
        val through = pairs.map { (one, two) ->
            when {
                PLAYER in listOf(one, two) -> PLAYER
                beats(entrants[one].team, entrants[two].team, random) -> one
                else -> two
            }
        }
        return copy(winners = winners.plusElement(through), earned = earned + money)
    }

    /** The bracket once the player has lost: the other battles of the round are never played */
    fun lostBracket(): List<List<BracketBattle>> = bracket.mapIndexed { index, battles ->
        if (index != round - 1) battles else battles.map { if (it.one == PLAYER || it.two == PLAYER) it.copy(winner = rival) else it }
    }
}

/** Whether a team beats [other], by how strong their species are and some luck */
internal fun beats(team: List<NewPokemon>, other: List<NewPokemon>, random: Random): Boolean {
    fun strength(pokemon: List<NewPokemon>) = pokemon.sumOf { Pokedex.species(it.pokemonId).baseStats.total }
    return random.nextDouble() < 1 / (1 + exp((strength(other) - strength(team)) / LUCK))
}

/** The Torneo Random, as `resources/tournament/tournament.json` says, so it can be tuned without touching the logic. */
class Tournament private constructor(private val data: TournamentData) {
    val rewards: TournamentRewards get() = data.rewards
    val trainers: List<TrainerCategory> get() = data.trainers
    val names: List<String> get() = data.men + data.women

    init {
        require(rewards.rounds.size == ROUNDS - 1) { "each round before the final needs its money" }
        require(rewards.run { rounds + win.run { listOf(money, reputation, repeatReputation, moneyWithoutRares) } }.all { it > 0 }) {
            "a reward of the tournament is empty"
        }
        require(trainers.toSet().size == trainers.size && trainers.size * 2 >= ENTRANTS - 1) { "there are too few classes of trainers" }
        require(names.toSet().size == names.size && data.men.size >= ENTRANTS - 1 && data.women.size >= 2) { "there are too few names" }
    }

    /** What winning that round pays */
    fun money(round: Int): Int = if (round < ROUNDS) rewards.rounds[round - 1] else rewards.win.money

    /** Draws the 16, each with their team, all made in the same way. At most two of the rivals are of the same class. */
    fun draw(random: Random): TournamentRun {
        val men = data.men.shuffled(random).iterator()
        val women = data.women.shuffled(random).iterator()
        val rivals = (trainers + trainers).shuffled(random).take(ENTRANTS - 1).map {
            val woman = it in WITH_WOMEN && random.nextBoolean()
            Entrant((if (woman) women else men).next(), it, lentTeam(random), woman)
        }
        return TournamentRun(listOf(Entrant(null, null, lentTeam(random))) + rivals)
    }

    companion object {
        /** The classes with a sprite of a woman too, in `Trainer/catalog/rivals.json` of the frontend */
        private val WITH_WOMEN = setOf(TrainerCategory.EXPERT)

        fun parse(json: String): Tournament = Tournament(Json.decodeFromString<TournamentData>(json))

        fun load(): Tournament = parse(
            checkNotNull(Tournament::class.java.getResourceAsStream("/tournament/tournament.json")) {
                "tournament.json is missing"
            }.use { it.readBytes().decodeToString() },
        )
    }
}
