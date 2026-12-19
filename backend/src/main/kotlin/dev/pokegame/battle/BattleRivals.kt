package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random

/** The most Pokémon a story trainer brings */
private const val STORY_RIVALS = 3

/** Levels of reputation that add one level to a story rival */
private const val REPUTATION_PER_LEVEL = 20

/** How far the level of a wild Pokémon may be from the average of the team */
private const val WILD_SPREAD = 2

/** Who is fought and by which rules */
data class Rival(val team: List<NewPokemon>, val rules: BattleRules)

/**
 * The provisional rival of a battle, until the story has its levels: a youngster with as many
 * Pokémon as the player (up to 3) in the story, and one wild Pokémon in the arcade.
 */
fun rivalFor(mode: BattleMode, team: List<NewPokemon>, reputationLevel: Int, random: Random): Rival {
    val average = (team.sumOf { it.level } + team.size / 2) / team.size
    return when (mode) {
        BattleMode.STORY -> {
            val level = average + reputationLevel / REPUTATION_PER_LEVEL
            Rival(
                List(minOf(team.size, STORY_RIVALS)) { randomRival(level, random) },
                BattleRules(OpponentKind.TRAINER, trainer = TrainerCategory.YOUNGSTER),
            )
        }

        BattleMode.ARCADE -> Rival(
            listOf(randomRival(average + random.nextInt(-WILD_SPREAD, WILD_SPREAD + 1), random)),
            BattleRules(OpponentKind.WILD, canFlee = true),
        )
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
