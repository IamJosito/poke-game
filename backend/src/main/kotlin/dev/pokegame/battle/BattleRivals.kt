package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random

/** Levels of reputation that add one level to a story rival */
private const val REPUTATION_PER_LEVEL = 20

/** Story battles won in a row that add one level to a story rival */
private const val STREAK_PER_LEVEL = 5

/** How far the level of a wild Pokémon may be from the average of the team */
private const val WILD_SPREAD = 2

/** Levels of reputation, and battles of the streak, that count as one point of strength */
private const val REPUTATION_PER_POINT = 10

/** Who is fought and by which rules */
data class Rival(val team: List<NewPokemon>, val rules: BattleRules)

/** What a story trainer of a difficulty is like: the most Pokémon they bring and what they are */
private data class StoryTier(val difficulty: Difficulty, val trainer: TrainerCategory, val size: Int)

private val STORY_TIERS = listOf(
    StoryTier(Difficulty.EASY, TrainerCategory.YOUNGSTER, 2),
    StoryTier(Difficulty.NORMAL, TrainerCategory.BUG_CATCHER, 3),
    StoryTier(Difficulty.HARD, TrainerCategory.HIKER, 4),
    StoryTier(Difficulty.VERY_HARD, TrainerCategory.VETERAN, BattleConfig.TEAM_SIZE),
)

/** Strength needed to reach each story tier after the first one, and each arcade difficulty */
private val STORY_STEPS = listOf(10, 20, 35)
private val ARCADE_STEPS = listOf(15, 30, 50)

/** The average level of the team, rounded */
fun averageLevel(team: List<NewPokemon>): Int = (team.sumOf { it.level } + team.size / 2) / team.size

/**
 * How hard a story rival is: the average level of the team plus the reputation (a point for each
 * 10 levels) and the streak. Bosses are for the leaders, so the story stops at very hard.
 */
fun storyDifficulty(average: Int, reputationLevel: Int, streak: Int): Difficulty =
    storyTier(average, reputationLevel, streak).difficulty

private fun storyTier(average: Int, reputationLevel: Int, streak: Int): StoryTier {
    val strength = average + reputationLevel / REPUTATION_PER_POINT + streak
    return STORY_TIERS[STORY_STEPS.count { strength >= it }]
}

/** How hard a wild Pokémon of the arcade is: only the average level of the team counts */
fun arcadeDifficulty(average: Int): Difficulty = STORY_TIERS[ARCADE_STEPS.count { average >= it }].difficulty

/**
 * The rival of a battle: a trainer in the story, whose number of Pokémon, level, category and
 * money depend on the team, the reputation and the streak; one wild Pokémon in the arcade, which
 * only depends on the team. What they hold depends on the difficulty.
 */
fun rivalFor(mode: BattleMode, team: List<NewPokemon>, reputationLevel: Int, streak: Int, random: Random): Rival {
    val average = averageLevel(team)
    return when (mode) {
        BattleMode.STORY -> {
            val tier = storyTier(average, reputationLevel, streak)
            val level = average + reputationLevel / REPUTATION_PER_LEVEL + streak / STREAK_PER_LEVEL
            val rivals = List(minOf(team.size, tier.size)) { randomRival(level, random) }
            Rival(
                equipped(rivals, tier.difficulty, wild = false, random),
                BattleRules(OpponentKind.TRAINER, tier.difficulty, tier.trainer),
            )
        }

        BattleMode.ARCADE -> {
            val difficulty = arcadeDifficulty(average)
            val wild = listOf(randomRival(average + random.nextInt(-WILD_SPREAD, WILD_SPREAD + 1), random))
            Rival(
                equipped(wild, difficulty, wild = true, random),
                BattleRules(OpponentKind.WILD, difficulty, canFlee = true),
            )
        }
    }
}

/** Any species that can be that level and has something to attack with, legendary ones apart */
private fun randomRival(wanted: Int, random: Random): NewPokemon {
    val level = wanted.coerceIn(MIN_WILD_LEVEL, MAX_LEVEL)
    val species = Pokedex.species.filter {
        rarityOf(it.id) != Rarity.LEGENDARY && Pokedex.minLevel(it.id) <= level &&
            Pokedex.movesAt(it.id, level).isNotEmpty()
    }.random(random)
    return newPokemon(species.id, false, level, random)
}
