package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.newPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertTrue

private const val MOST_TURNS = 40

/** Each species of the game, with each of its abilities, fights at random to be sure that nothing breaks */
class EverySpeciesTest {
    private val items = HELD_ITEMS.keys.toList()

    /** With any moves it can be taught, and any item */
    private fun fighter(id: Int, ability: String, random: Random): NewPokemon {
        val moves = Pokedex.learnableMoves(id, 50).shuffled(random).take(4)
        return newPokemon(id, false, 50, random).copy(ability = ability, moves = moves, heldItem = items.random(random))
    }

    private fun anyone(random: Random) = Pokedex.species.random(random).let { fighter(it.id, it.abilities.random(random).id, random) }

    private fun eachOne(fight: (NewPokemon, Random) -> BattleState) {
        for (species in Pokedex.species) for (ability in species.abilities) {
            val random = Random(species.id)
            val own = fighter(species.id, ability.id, random)
            val state = runCatching { fight(own, random) }.getOrElse { throw AssertionError("$own", it) }
            for (side in SideId.entries) for (member in state.team(side).members) {
                assertTrue(member.hp in 0..member.stats.hp, "$own ${member.hp}/${member.stats.hp}")
            }
        }
    }

    @Test
    fun `against a trainer that thinks`() = eachOne { own, random ->
        var state = BattleEngine.start(
            listOf(own, anyone(random)),
            listOf(anyone(random), anyone(random)),
            BattleRules(OpponentKind.TRAINER, Difficulty.VERY_HARD, TrainerCategory.VETERAN),
            random,
        ).state
        while (state.phase != Phase.ENDED && state.turn < MOST_TURNS) {
            state = if (state.phase == Phase.REPLACING) {
                BattleEngine.replace(state, state.choices(SideId.PLAYER).random(random), random).state
            } else {
                val move = state.usableMoves(SideId.PLAYER).randomOrNull(random)?.id ?: BattleConfig.STRUGGLE
                BattleEngine.playTurn(state, Action.UseMove(move), BattleAi.action(state, random), random).state
            }
        }
        state
    }

    @Test
    fun `against a friend, and as each of them sees it`() = eachOne { own, random ->
        var state = BattleEngine.start(listOf(anyone(random), own), listOf(own, anyone(random)), versusRules(false), random).state
        while (state.phase != Phase.ENDED && state.turn < MOST_TURNS) {
            val result = BattleEngine.playVersus(state, state.awaiting.associateWith { state.randomAction(it, random) }, random)
            state = result.state
            SideId.entries.forEach {
                state.viewFor(it)
                result.events.viewFor(it)
            }
        }
        state
    }
}
