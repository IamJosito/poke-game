package dev.pokegame.battle

import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val SHEDINJA = 292

class ShedinjaTest : DuelTest() {
    private fun shedinja(vararg moves: String) = able(WONDER_GUARD, SHEDINJA, *moves)

    @Test
    fun `it has a single HP at any level, with any points and nature, and nobody else does`() {
        for (level in 1..MAX_LEVEL) for (points in listOf(0, 1, 32)) for (nature in listOf("hardy", "adamant")) {
            val stats = Pokedex.stats(SHEDINJA, level, nature, StatBlock(hp = points, attack = points))
            assertEquals(1, stats.hp, "$level $points $nature")
        }
        // The rest of its stats are as those of the others
        assertEquals((2 * 90 + 31) / 2 + 5 + 32, Pokedex.stats(SHEDINJA, 50, "hardy", StatBlock(hp = 32, attack = 32)).attack)
        assertEquals(listOf(SHEDINJA), Pokedex.species.filter { Pokedex.stats(it.id, 50, "hardy", StatBlock()).hp == 1 }.map { it.id })
    }

    @Test
    fun `it fights with it, also after going up a level`() {
        val almost = Pokedex.experienceToNext(SHEDINJA, 30, 0) - 1
        val state = battle(pokemon(SHEDINJA, 30, "scratch", experience = almost), pokemon(RATTATA, 5, "growl")).withRival { it.copy(hp = 1) }
        val result = state.turn()

        val levelUp = result.all<BattleEvent.LevelUp>().first()
        assertEquals(listOf(1, 1), listOf(levelUp.before.hp, levelUp.after.hp))
        assertEquals(1, result.state.player.current.hp)
        assertTrue(result.state.player.current.pokemon.level > 30)
    }

    @Test
    fun `only what is super effective, and what is not an attack, brings it down`() {
        fun after(move: String) = duel(plain(charizard, move), shedinja("splash")).play(move).theirs.hp
        assertEquals(listOf(1, 1, 0, 0), listOf("strength", "surf", "flamethrower", "shadow-ball").map(::after))
        val poisoned = duel(plain(charizard, "splash"), shedinja("splash")).withRival { it.copy(status = Status.POISON) }
        assertEquals(0, poisoned.play("splash").theirs.hp)
        val burnt = duel(plain(charizard, "flamethrower"), shedinja("splash").copy(heldItem = FOCUS_SASH))
        assertEquals(1, burnt.play("flamethrower").theirs.hp)
    }

    @Test
    fun `it has no HP to give for a Substitute, a Belly Drum nor the like`() {
        for (move in listOf("substitute", "belly-drum", "fillet-away", "clangorous-soul", "shed-tail")) {
            val result = duel(shedinja(move)).play(move)
            assertTrue(result.failed(), move)
            assertEquals(1, result.mine.hp, move)
            assertEquals(0, result.mine.substitute, move)
            assertEquals(emptyMap(), result.mine.stages, move)
        }
        // Nor does a rival with it try
        assertTrue(pointlessBySubstitute(duel(plain(charizard, "tackle"), shedinja("substitute")), Pokedex.move("substitute")))
    }

    @Test
    fun `a rival with it brings nothing to recover with`() {
        val items = suitableItems(newPokemon(SHEDINJA, false, 50, Random(1)))
        assertTrue(FOCUS_SASH in items)
        assertTrue("lum-berry" in items)
        for (item in listOf("leftovers", "sitrus-berry", "oran-berry", "figy-berry", "shell-bell", "babiri-berry")) assertFalse(item in items, item)
    }
}
