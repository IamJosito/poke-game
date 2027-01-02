package dev.pokegame.challenge

import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private val TYPES = listOf(
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug",
    "rock", "ghost", "dragon", "dark", "steel",
)

class ChallengeTeamTest {
    @Test
    fun `every type has a team of its own at any level, around the level asked for`() {
        for (type in TYPES) {
            for (level in listOf(1, 12, 30, 60, 100)) {
                val team = challengeTeam(type, 6, level, Random(level))

                assertEquals(6, team.size, "$type $level")
                for (pokemon in team) {
                    val species = Pokedex.species.single { it.id == pokemon.pokemonId }
                    assertTrue(type in species.types, "${species.name} is not $type")
                    assertTrue(!species.legendary, species.name)
                    assertTrue(pokemon.moves.isNotEmpty(), species.name)
                    assertTrue(pokemon.level >= Pokedex.minLevel(species.id), species.name)
                    for (move in pokemon.moves.map(Pokedex::move)) {
                        val power = move.power ?: 0
                        val learnt = move.id in Pokedex.movesAt(species.id, pokemon.level)
                        assertTrue(learnt || power <= maxOf(level, 2) + 50, "${species.name} knows ${move.id} at $level")
                    }
                }
            }
        }
    }

    @Test
    fun `the ace goes last, one level above, and the rest at most two below`() {
        val levels = challengeTeam("water", 6, 40, Random(1)).map { it.level }

        assertEquals(41, levels.last())
        assertTrue(levels.dropLast(1).all { it in 38..40 }, "$levels")
    }
}
