package dev.pokegame.gyms

import dev.pokegame.items.HeldItemCatalog
import kotlin.random.Random
import kotlinx.serialization.Serializable

/** How many of the Elite Four are fought before the Champion */
const val ELITE_RIVALS = 4

/** The battles in a row, the last one against the Champion */
const val LEAGUE_BATTLES = ELITE_RIVALS + 1

/**
 * One of the Elite Four or a Champion, with the id and the [region] of `Trainer/catalog/rivals.json` of the
 * frontend, both needed as some are in two regions. The [type] is null when their team is of several.
 */
@Serializable
data class LeagueRival(
    val id: String,
    val region: String,
    val type: String? = null,
    val team: List<LeaderPokemon>,
) {
    /** How it is saved */
    val key: String get() = "$region/$id"
    val minLevel: Int get() = team.minOf { it.level }
    val averageLevel: Double get() = team.map { it.level }.average()
}

/** Everyone who can be drawn */
@Serializable
data class LeagueRivals(val eliteFour: List<LeagueRival>, val champions: List<LeagueRival>)

/** What the Champion pays: [money], [reputation] and [item] the first time, and [repeatMoney] the next ones. */
@Serializable
data class ChampionReward(val money: Int, val reputation: Int, val item: String, val repeatMoney: Int)

/** What each battle before the Champion pays the first time it is ever won, and the next ones */
@Serializable
data class LeagueRewards(val battles: List<Int>, val repeatBattles: List<Int>, val champion: ChampionReward)

/** The Elite Four and the Champion: five battles in a row against rivals of any region. */
class League(
    rivals: LeagueRivals,
    private val rewards: LeagueRewards,
    difficulty: GymDifficulty = GymDifficulty.NORMAL,
) {
    val eliteFour: List<LeagueRival> = rivals.eliteFour
    val champions: List<LeagueRival> = rivals.champions
    private val byKey = (eliteFour + champions).associateBy { it.key }

    /** Only one for the five battles: the level of the weakest Pokémon of all those that can come out, unless there is a cap */
    val requiredLevel: Int

    init {
        val all = eliteFour + champions
        require(byKey.size == all.size) { "two rivals of the league are the same" }
        // One of those drawn may be the same person as the Champion
        require(eliteFour.distinctBy { it.id }.size > ELITE_RIVALS && champions.isNotEmpty()) { "the league has too few rivals" }
        for (rival in all) {
            require(rival.team.isNotEmpty()) { "${rival.key} has no team" }
            for (pokemon in rival.team) require(Gyms.isKnown(pokemon)) { "there is no ${pokemon.species}" }
        }
        require(listOf(rewards.battles, rewards.repeatBattles).all { it.size == ELITE_RIVALS }) {
            "each battle of the league needs its reward"
        }
        val money = rewards.battles + rewards.repeatBattles + rewards.champion.run { listOf(money, reputation, repeatMoney) }
        require(money.all { it > 0 }) { "a reward of the league is empty" }
        require(HeldItemCatalog.isObject(rewards.champion.item)) { "the item of the Champion is unknown" }
        requiredLevel = if (difficulty.levelCap == null) all.minOf { it.minLevel } else ANY_LEVEL
    }

    fun rival(key: String): LeagueRival = byKey.getValue(key)

    fun isChampion(rival: LeagueRival): Boolean = champions.any { it.key == rival.key }

    /**
     * Four different ones of any region, from the weakest to the strongest, if they are not all alike, and then a Champion. Nobody comes out
     * twice, not even who is in the league of two regions.
     */
    fun draw(random: Random): List<LeagueRival> {
        val champion = champions.random(random)
        val four = eliteFour.filter { it.id != champion.id }
            .shuffled(random)
            .distinctBy { it.id }
            .take(ELITE_RIVALS)
            .sortedBy { it.averageLevel }
        return four + champion
    }

    /** What winning the battle [number], from 1 to 5, pays the first time, or any other one */
    fun reward(number: Int, firstWin: Boolean): GymReward {
        val champion = rewards.champion
        return when {
            number < LEAGUE_BATTLES -> GymReward((if (firstWin) rewards.battles else rewards.repeatBattles)[number - 1])
            firstWin -> GymReward(champion.money, champion.reputation, champion.item)
            else -> GymReward(champion.repeatMoney)
        }
    }
}
