package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.GlobalItem
import dev.pokegame.items.GlobalItem.AMULET_COIN
import dev.pokegame.items.GlobalItem.EXP_SHARE
import dev.pokegame.items.GlobalItem.LUCKY_EGG
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The three items that count for a whole team without being held */
class GlobalItemsTest {
    private val charmander = pokemon(CHARMANDER, 15, "scratch", "splash")
    private val squirtle = pokemon(SQUIRTLE, 20, "tackle", "splash")
    private val pikachu = pokemon(PIKACHU, 18, "splash")
    private val rattata = pokemon(RATTATA, 12, "splash")

    private fun rules(vararg own: GlobalItem, rules: BattleRules = TRAINER) = rules.withGlobalItems(own.toSet())

    private fun start(
        rules: BattleRules,
        player: List<NewPokemon> = listOf(charmander, squirtle, pikachu),
        rival: List<NewPokemon> = listOf(rattata),
    ) = BattleEngine.start(player, rival, rules, Unlucky()).state

    /** The one out knocks out the rival in front, which is left with 1 HP */
    private fun BattleState.knockOut() = withRival { it.copy(hp = 1) }.turn()

    private fun TurnResult.gained() = all<Experience>().map { it.index to it.amount }

    private fun amount(level: Int, multipliers: ExperienceMultipliers = ExperienceMultipliers()) =
        experienceFor(Pokedex.species(RATTATA).baseExperience, 12, level, multipliers)

    private val half = ExperienceMultipliers(share = 0.5)
    private val egg = ExperienceMultipliers(luckyEgg = 1.5)

    @Test
    fun `without them only who fought gets experience, and the money is the usual`() {
        val result = start(rules()).knockOut()

        assertEquals(listOf(0 to amount(15)), result.gained())
    }

    @Test
    fun `with the Exp Share who has not fought gets half, after the one out and in the order of the team`() {
        val result = start(rules(EXP_SHARE)).knockOut()

        assertEquals(listOf(0 to amount(15), 1 to amount(20, half), 2 to amount(18, half)), result.gained())
        assertEquals(amount(20, half), result.state.player.members[1].pokemon.experience)
    }

    @Test
    fun `with the Exp Share who fought still gets all of it`() {
        val switched = BattleEngine.playTurn(start(rules(EXP_SHARE)), Action.Switch(1), Action.UseMove("splash"), Unlucky()).state

        val result = switched.knockOut()

        assertEquals(listOf(1 to amount(20), 0 to amount(15), 2 to amount(18, half)), result.gained())
    }

    @Test
    fun `a fainted one and one of level 100 get nothing with the Exp Share`() {
        val state = start(rules(EXP_SHARE), listOf(charmander, squirtle, pokemon(PIKACHU, 100, "splash")))
        val fainted = state.copy(
            player = state.player.copy(
                members = state.player.members.mapIndexed { index, it -> if (index == 1) it.copy(hp = 0) else it },
            ),
        )

        assertEquals(listOf(0 to amount(15)), fainted.knockOut().gained())
    }

    @Test
    fun `the Lucky Egg gives the whole team half as much again`() {
        val switched = BattleEngine.playTurn(start(rules(LUCKY_EGG)), Action.Switch(1), Action.UseMove("splash"), Unlucky()).state

        assertEquals(listOf(1 to amount(20, egg), 0 to amount(15, egg)), switched.knockOut().gained())
    }

    @Test
    fun `the Amulet Coin doubles the money and never the reputation`() {
        val usual = start(rules()).knockOut().all<Rewards>().single()

        val coin = start(rules(AMULET_COIN)).knockOut().all<Rewards>().single()

        assertTrue(usual.money > 0)
        assertEquals(Rewards(usual.reputation, usual.money * 2), coin)
    }

    @Test
    fun `the three work at once`() {
        val usual = start(rules()).knockOut().all<Rewards>().single().money

        val result = start(rules(EXP_SHARE, LUCKY_EGG, AMULET_COIN)).knockOut()

        val both = ExperienceMultipliers(luckyEgg = 1.5, share = 0.5)
        assertEquals(listOf(0 to amount(15, egg), 1 to amount(20, both), 2 to amount(18, both)), result.gained())
        assertEquals(usual * 2, result.all<Rewards>().single().money)
    }

    @Test
    fun `a battle that gives no experience gives none with them`() {
        val none = TRAINER.copy(givesExperience = false)

        assertEquals(emptyList(), start(rules(EXP_SHARE, LUCKY_EGG, rules = none)).knockOut().gained())
    }

    @Test
    fun `one that has not fought also evolves at the end`() {
        val almost = pokemon(CHARMANDER, 15, "splash", experience = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1)
        val team = listOf(squirtle, almost)

        val result = start(rules(EXP_SHARE), team).knockOut()

        assertEquals(listOf(1 to CHARMELEON), result.all<Evolved>().map { it.index to it.to })
    }

    @Test
    fun `catching shares the experience too`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true, catching = CatchRules(ranked = true))

        val result = BattleEngine.playTurn(
            start(rules(EXP_SHARE, rules = wild)),
            Action.ThrowBall("master-ball", ThrowQuality.NORMAL),
            Action.UseMove("splash"),
            Unlucky(),
        )

        assertEquals(Outcome.CAUGHT, result.state.outcome)
        assertEquals(listOf(0, 1, 2), result.all<Experience>().map { it.index })
    }

    @Test
    fun `in a versus battle each side fights with its own`() {
        val versus = versusRules(experience = true).withGlobalItems(setOf(EXP_SHARE), setOf(LUCKY_EGG))
        val state = BattleEngine.start(listOf(charmander, squirtle), listOf(rattata, pikachu), versus, Unlucky()).state

        val mine = state.withRival { it.copy(hp = 1) }
        val own = BattleEngine.playVersus(mine, mapOf(SideId.PLAYER to Action.UseMove("scratch"), SideId.RIVAL to Action.UseMove("splash")), Unlucky())
        assertEquals(listOf(0, 1), own.all<Experience>().map { it.index })

        val theirs = state.copy(
            player = state.player.with(state.player.current.copy(hp = 1)),
            rival = state.rival.copy(members = state.rival.members.map { it.copy(hp = it.stats.hp) }),
        )
        val other = BattleEngine.playVersus(
            theirs,
            mapOf(SideId.PLAYER to Action.UseMove("splash"), SideId.RIVAL to Action.UseMove("splash")),
            Unlucky(),
        )
        assertEquals(emptyList(), other.all<Experience>())
        assertEquals(setOf(EXP_SHARE), state.viewFor(SideId.PLAYER).globalItems.toSet())
        assertEquals(setOf(LUCKY_EGG), state.viewFor(SideId.RIVAL).globalItems.toSet())
    }

    @Test
    fun `a battle saved when they were held keeps them for the whole team, and nobody holds them`() {
        val team = listOf(charmander.copy(heldItem = "lucky-egg"), squirtle.copy(heldItem = "amulet-coin"), pikachu.copy(heldItem = "leftovers"))
        val old = Json.encodeToString(start(TRAINER, team, listOf(rattata.copy(heldItem = "lucky-egg"))))
        assertTrue("globalItems" !in old)

        val loaded = Json.decodeFromString<BattleState>(old).withGlobalItems()

        assertEquals(mapOf(SideId.PLAYER to setOf(LUCKY_EGG, AMULET_COIN), SideId.RIVAL to emptySet()), loaded.rules.globalItems)
        assertEquals(listOf(null, null, "leftovers"), loaded.player.members.map { it.heldItem })
        assertEquals(listOf(null, null, "leftovers"), loaded.player.members.map { it.pokemon.heldItem })
        // The one of a wild Pokémon or of a rival stays on it
        assertEquals("lucky-egg", loaded.rival.current.heldItem)
        assertEquals(amount(15, egg), loaded.knockOut().gained().single().second)
        assertEquals(loaded, loaded.withGlobalItems())
    }

    @Test
    fun `an old versus battle gives each side what its team held`() {
        val old = BattleEngine.start(
            listOf(charmander.copy(heldItem = "amulet-coin")),
            listOf(rattata.copy(heldItem = "lucky-egg")),
            versusRules(experience = true),
            Unlucky(),
        ).state

        val loaded = old.withGlobalItems()

        assertEquals(mapOf(SideId.PLAYER to setOf(AMULET_COIN), SideId.RIVAL to setOf(LUCKY_EGG)), loaded.rules.globalItems)
        assertNull(loaded.rival.current.heldItem)
    }
}
