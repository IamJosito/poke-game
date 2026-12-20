package dev.pokegame.pokedex

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AbilityTextsTest {
    @Test
    fun `every ability is described and explained in both languages`() {
        for (id in Pokedex.species.flatMap { species -> species.abilities.map { it.id } }.toSet()) {
            val ability = Pokedex.ability(id)
            listOf(ability.description, ability.effect)
                .flatMap { listOf(it.es, it.en) }
                .forEach { assertTrue(!it.isNullOrBlank(), id) }
            assertFalse("Overworld" in ability.effect.en.orEmpty(), id)
        }
    }
}
