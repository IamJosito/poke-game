package dev.pokegame.battle

import dev.pokegame.captures.evolvedAbility
import dev.pokegame.items.GlobalItem
import dev.pokegame.battle.BattleEvent.Ended
import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.LevelUp
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class BattleRewardsTest {
    private val rattata = pokemon(RATTATA, 12, "tackle")

    /** The player knocks the rival out, which is left with 1 HP */
    private fun win(player: NewPokemon, rules: BattleRules = TRAINER) =
        battle(player, rattata, rules).withRival { it.copy(hp = 1) }.turn()

    @Test
    fun `beating a Rattata of level 12 gives a Charmander of level 15 100 experience`() {
        val result = win(pokemon(CHARMANDER, 15, "scratch"))

        assertEquals(
            listOf(
                Fainted(SideId.RIVAL),
                Experience(0, 100, 15, 100),
                Rewards(15, 16),
                Ended(Outcome.WON),
            ),
            result.events.drop(2),
        )
    }

    @Test
    fun `the formula of the topic, with its multipliers`() {
        assertEquals(623, experienceFor(100, beatenLevel = 25, level = 20))
        assertEquals(934, experienceFor(100, 25, 20, ExperienceMultipliers(trade = 1.5)))
    }

    @Test
    fun `there is a curve for each of the six growth rates`() {
        val curves = listOf("slow", "medium", "fast", "medium-slow", "slow-then-very-fast", "fast-then-very-slow")
        val topLevel = listOf(1_250_000, 1_000_000, 800_000, 1_059_860, 600_000, 1_640_000)

        assertEquals(topLevel, curves.map { Pokedex.growthRate(it).last() })
    }

    @Test
    fun `a level up works the stats out again and keeps the damage`() {
        val state = battle(pokemon(CHARMANDER, 14, "scratch"), rattata)
        val almost = Pokedex.experienceToNext(CHARMANDER, 14, 0) - 1
        val result = state
            .withPlayer { it.copy(hp = it.hp - 5, pokemon = it.pokemon.copy(experience = almost)) }
            .withRival { it.copy(hp = 1) }
            .turn()

        val levelUp = result.all<LevelUp>().single()
        val after = result.state.player.current
        assertEquals(15, levelUp.level)
        assertEquals(state.player.current.stats, levelUp.before)
        assertEquals(after.stats, levelUp.after)
        assertEquals(after.stats.hp - 5, after.hp)
    }

    @Test
    fun `it evolves after winning, once it has reached its level`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val result = win(pokemon(CHARMANDER, 15, "scratch", experience = almost))

        val evolution = result.all<Evolved>().single()
        assertEquals(CHARMANDER to CHARMELEON, evolution.from to evolution.to)
        assertEquals(CHARMELEON, result.state.player.current.pokemon.pokemonId)
        assertEquals(result.state.player.current.stats, evolution.after)
        assertTrue(result.events.indexOf(evolution) < result.events.indexOf(Ended(Outcome.WON)))
    }

    /** What a Pokémon of [level], about to go up to the next one, evolves into with each of the seeds */
    private fun evolutions(id: Int, level: Int, seeds: IntRange, item: String? = null): Set<Int> {
        val almost = Pokedex.experienceToNext(id, level, 0) - 1
        val state = battle(pokemon(id, level, "tackle", experience = almost).copy(heldItem = item), rattata)
            .withRival { it.copy(hp = 1) }
        return seeds.flatMap { seed ->
            val result = BattleEngine.playTurn(state, Action.UseMove("tackle"), Action.UseMove("tackle"), Random(seed))
            result.all<Evolved>().map { it.to }
        }.toSet()
    }

    @Test
    fun `it evolves into species of another generation, by happiness too`() {
        // Golbat into Crobat, Chansey into Blissey, and Pichu into the Pikachu that was there before
        assertEquals(setOf(169), evolutions(42, 31, 1..5))
        assertEquals(emptySet(), evolutions(42, 30, 1..5))
        assertEquals(setOf(242), evolutions(113, 24, 1..5))
        assertEquals(setOf(25), evolutions(172, 11, 1..5))
        assertEquals(emptySet(), evolutions(113, 23, 1..5))
        // Not while it holds an Everstone, nor into those that are not in the game
        assertEquals(emptySet(), evolutions(42, 31, 1..5, EVERSTONE))
        assertEquals(emptySet(), evolutions(83, 40, 1..5))
        // Sneasel, Piloswine and Happiny, which ask for what is not in the game, and Nincada, only into Ninjask
        assertEquals(listOf(setOf(461), setOf(473), setOf(113)), listOf(215 to 24, 221 to 42, 440 to 11).map { (id, level) -> evolutions(id, level, 1..5) })
        assertEquals(setOf(291), evolutions(290, 19, 1..20))
    }

    @Test
    fun `who has several evolutions gets any of them`() {
        assertEquals(setOf(106, 107, 237), evolutions(236, 19, 1..60))
        assertEquals(setOf(196, 197, 470, 471), evolutions(133, 24, 1..60))
        assertEquals(setOf(413, 414), evolutions(412, 19, 1..60))
        // Slowking only comes from a trade
        assertEquals(setOf(80), evolutions(79, 36, 1..10))
    }

    @Test
    fun `an ability the evolution lacks becomes the one of its slot`() {
        // Caterpie to Metapod, Nidoran to Nidorina and Kadabra to Alakazam
        assertEquals("shed-skin", evolvedAbility("shield-dust", 10, 11))
        assertEquals("poison-point", evolvedAbility("poison-point", 29, 30))
        assertEquals("magic-guard", evolvedAbility("magic-guard", 64, 65))

        val almost = Pokedex.experienceToNext(10, 7, 0) - 1
        val caterpie = pokemon(10, 7, "tackle", experience = almost).copy(ability = "shield-dust")

        assertEquals("shed-skin", win(caterpie).state.player.current.pokemon.ability)
    }

    @Test
    fun `nothing evolves after a lost battle`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val state = BattleEngine.start(
            listOf(pokemon(CHARMANDER, 15, "scratch", experience = almost)),
            listOf(rattata, rattata),
            TRAINER,
        ).state
        // Knocks one rival out and is knocked out by the next one
        val next = state.withRival { it.copy(hp = 1) }.turn().state.withPlayer { it.copy(hp = 1) }

        val result = next.turn()

        assertEquals(Outcome.LOST, result.state.outcome)
        assertTrue(result.all<Evolved>().isEmpty())
        assertEquals(16, result.state.player.current.pokemon.level)
    }

    @Test
    fun `at level 100 there is no experience left to get`() {
        assertTrue(win(pokemon(CHARMANDER, 100, "scratch")).all<Experience>().isEmpty())
    }

    @Test
    fun `money depends on the trainer and the difficulty, and wild Pokémon pay none`() {
        val charmander = pokemon(CHARMANDER, 15, "scratch")
        val champion = BattleRules(OpponentKind.LEADER, Difficulty.VERY_HARD, TrainerCategory.CHAMPION)

        assertEquals(Rewards(25, 309), win(charmander, champion).all<Rewards>().single())
        assertEquals(Rewards(10, 0), win(charmander, BattleRules(OpponentKind.WILD)).all<Rewards>().single())
    }

    @Test
    fun `the extra of the streak goes on the money of the trainer, rounded up once at the end`() {
        val charmander = pokemon(CHARMANDER, 15, "scratch")
        fun money(bonus: Int, difficulty: Difficulty = Difficulty.EASY, category: TrainerCategory = TrainerCategory.HIKER) =
            win(charmander, BattleRules(OpponentKind.TRAINER, difficulty, category, moneyBonus = bonus)).all<Rewards>().single().money

        // 23 + 12 / 2 = 29
        assertEquals(listOf(29, 31, 32, 44), listOf(0, 5, 10, 50).map { money(it) })
        // (10 + 6) * 1.25 = 20 and (12 + 6) * 1.25 = 22.5, which is 24.75 and not 23 * 1.1 = 25.3
        assertEquals(22, money(10, Difficulty.HARD, TrainerCategory.YOUNGSTER))
        assertEquals(25, money(10, Difficulty.HARD, TrainerCategory.BUG_CATCHER))
    }

    @Test
    fun `an Amulet Coin doubles the extra of the streak too, but the Pay Days have none`() {
        val rules = BattleRules(OpponentKind.TRAINER, Difficulty.EASY, TrainerCategory.HIKER, moneyBonus = 50)
        val coin = rules.withGlobalItems(setOf(GlobalItem.AMULET_COIN))

        // 29 * 1.5 = 43.5
        assertEquals(88, win(pokemon(CHARMANDER, 15, "scratch"), coin).all<Rewards>().single().money)
        val state = battle(pokemon(CHARMANDER, 15, "scratch"), rattata, rules).withRival { it.copy(hp = 1) }
        assertEquals(44 + 75, state.copy(coins = 75).turn().all<Rewards>().single().money)
    }
}
