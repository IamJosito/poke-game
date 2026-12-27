package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.LevelUp
import dev.pokegame.captures.NewPokemon
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.pokedex.Pokedex
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class LevelCapTest {
    private val rules = TRAINER.copy(gymDifficulty = GymDifficulty.HARD)
    private val rattata = pokemon(RATTATA, 50, "tackle")

    private fun start(player: NewPokemon) = battle(player, rattata, rules)

    /** The rival is left with 1 HP and is knocked out */
    private fun win(player: NewPokemon) = start(player).withRival { it.copy(hp = 1) }
        .withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.turn()

    private fun stats(id: Int, level: Int) = pokemon(id, level).let { Pokedex.stats(id, level, it.nature, it.points) }

    @Test
    fun `one above the cap fights at it with the stats of that level, and the rest at their own`() {
        val capped = start(pokemon(CHARMANDER, 62, "scratch", experience = 40)).player.current
        assertEquals(50, capped.pokemon.level)
        assertEquals(stats(CHARMANDER, 50), capped.stats)
        assertEquals(capped.stats.hp, capped.hp)
        assertEquals(Progress(62, 40), capped.progress)

        for (level in listOf(34, 50)) {
            val own = start(pokemon(CHARMANDER, level, "scratch", experience = 7)).player.current
            assertEquals(stats(CHARMANDER, level), own.stats)
            assertNull(own.real)
            assertEquals(Progress(level, 7), own.progress)
        }
        assertEquals(62, battle(pokemon(CHARMANDER, 62, "scratch"), rattata).player.current.pokemon.level)
    }

    @Test
    fun `it wins the experience of its own level, which goes up while it fights as before`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 62, 0) - 1
        val result = win(pokemon(CHARMANDER, 62, "scratch", experience = almost).copy(heldItem = EVERSTONE))

        val gained = result.all<Experience>().single()
        val beaten = Pokedex.species(RATTATA).baseExperience
        assertEquals(experienceFor(beaten, beatenLevel = 50, level = 62), gained.amount)
        assertEquals(63 to gained.amount - 1, gained.level to gained.experience)
        val levelUp = result.all<LevelUp>().single()
        assertEquals(63, levelUp.level)
        assertEquals(stats(CHARMANDER, 62) to stats(CHARMANDER, 63), levelUp.before to levelUp.after)
        val after = result.state.player.current
        assertEquals(50, after.pokemon.level)
        assertEquals(stats(CHARMANDER, 50), after.ownStats)
        assertEquals(Progress(63, gained.amount - 1), after.progress)
    }

    @Test
    fun `one that goes over the cap in the battle stays at it`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 50, 0) - 1
        val result = win(pokemon(CHARMANDER, 50, "scratch", experience = almost).copy(heldItem = EVERSTONE))

        val after = result.state.player.current
        assertEquals(50, after.pokemon.level)
        assertEquals(51, after.progress.level)
        assertEquals(stats(CHARMANDER, 50), after.ownStats)
        assertEquals(stats(CHARMANDER, 51), result.all<LevelUp>().single().after)
    }

    @Test
    fun `it evolves by its own level`() {
        // Dragonair evolves at 55
        val almost = Pokedex.experienceToNext(148, 54, 0) - 1
        val result = win(pokemon(148, 54, "swift", experience = almost))

        val evolution = result.all<Evolved>().single()
        assertEquals(148 to 149, evolution.from to evolution.to)
        assertEquals(stats(149, 55), evolution.after)
        val after = result.state.player.current
        assertEquals(149 to 50, after.pokemon.pokemonId to after.pokemon.level)
        assertEquals(stats(149, 50), after.ownStats)
        assertEquals(55, after.progress.level)
    }

    @Test
    fun `at level 100 it gets no experience either`() {
        assertTrue(win(pokemon(CHARMANDER, 100, "scratch")).all<Experience>().isEmpty())
    }
}
