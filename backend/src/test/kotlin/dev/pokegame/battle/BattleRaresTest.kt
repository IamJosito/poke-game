package dev.pokegame.battle

import dev.pokegame.items.ChosenRare
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemGain
import dev.pokegame.items.giveObject
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.prices.PriceList
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.wallet.walletOf
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Whatever is rolled out of 100 gives [percent]; the rest is left to a luck that is always the same */
internal class PercentRoll(private val percent: Int) : Random() {
    private val rest = Random(3)
    override fun nextBits(bitCount: Int) = rest.nextBits(bitCount)
    override fun nextInt(until: Int) = if (until == 100) percent else rest.nextInt(until)
}

class BattleRaresTest {
    private val prices = PriceList()
    private val lucky = PercentRoll(RARE_CHANCE - 1)
    private val unlucky = PercentRoll(RARE_CHANCE)

    private fun inTransaction(block: () -> Unit) = withApi { source ->
        registerAndGetToken("ash")
        transaction(Database.connect(source)) { block() }
    }

    private fun win(times: Int, random: Random = unlucky) = List(times) { winRare(1, prices, random) }.last()

    private fun own(items: List<String>) = items.forEach { giveObject(1, it) }

    @Test
    fun `only trainers at very hard or above give rare items`() {
        val trainer = OpponentKind.TRAINER
        assertTrue(BattleRules(trainer, Difficulty.VERY_HARD, TrainerCategory.VETERAN).givesRares)
        assertFalse(BattleRules(OpponentKind.LEADER, Difficulty.BOSS, TrainerCategory.GYM_LEADER).givesRares)
        assertFalse(BattleRules(trainer, Difficulty.HARD, TrainerCategory.HIKER).givesRares)
        assertFalse(BattleRules(OpponentKind.WILD, Difficulty.VERY_HARD).givesRares)
        assertFalse(BattleRules(OpponentKind.FRIEND, Difficulty.VERY_HARD).givesRares)
    }

    @Test
    fun `5 wins out of 100 give a rare item at random`() = inTransaction {
        assertNull(win(1).won)
        assertEquals(emptySet(), ownedObjectsOf(1))

        val won = assertNotNull(win(1, lucky).won)

        assertTrue(won.itemId in HeldItemCatalog.RARE_IDS)
        assertNull(won.money)
        assertEquals(setOf(won.itemId), ownedObjectsOf(1))
        assertEquals(0, walletOf(1).pokedollars)
        assertEquals(5, (0..99).count { winRare(1, prices, PercentRoll(it)).won != null })
    }

    @Test
    fun `a repeated one pays 10000`() = inTransaction {
        own(HeldItemCatalog.RARE_IDS)

        val won = assertNotNull(win(1, lucky).won)

        assertEquals(10_000, won.money)
        assertEquals(10_000, walletOf(1).pokedollars)
    }

    @Test
    fun `the tenth win gives one to choose among three the user does not have`() = inTransaction {
        own(HeldItemCatalog.RARE_IDS.take(4))
        assertEquals(RareStanding(0, null), rareStanding(1, unlucky))
        assertEquals(RareStanding(9, null), win(9).standing)

        val tenth = win(1).standing

        assertEquals(10, tenth.wins)
        val options = assertNotNull(tenth.options)
        assertEquals(3, options.distinct().size)
        assertTrue(options.all { it in HeldItemCatalog.RARE_IDS.drop(4) })
        // They wait as they are, whatever the luck, also after more wins
        assertEquals(tenth, rareStanding(1, Random(99)))
        assertEquals(RareStanding(1, options), winRare(1, prices, PercentRoll(50)).standing)

        val picked = options[1]
        val chosen = assertIs<ChooseBattleRareResult.Chosen>(chooseRare(1, picked, prices, unlucky))
        assertEquals(ChosenRare(picked, null), chosen.rare)
        assertEquals(RareStanding(1, null), chosen.standing)
        assertTrue(picked in ownedObjectsOf(1))
        assertEquals(RareStanding(9, null), win(8).standing)
        assertFalse(picked in assertNotNull(win(1).standing.options))
    }

    @Test
    fun `the tenth win may give one at random too, which is then not an option`() = inTransaction {
        // Only four are missing, so the one won would be likely to be among them
        own(HeldItemCatalog.RARE_IDS.drop(4))
        repeat(9) { win(1) }
        // Until the luck brings one of those missing
        val missing = HeldItemCatalog.RARE_IDS.take(4)
        val tenth = generateSequence(1) { it + 1 }
            .map { seed -> seed to HeldItemCatalog.RARE_IDS.random(Random(seed)) }
            .first { it.second in missing }
            .let { (seed, _) ->
                val rest = Random(seed)
                winRare(1, prices, object : Random() {
                    override fun nextBits(bitCount: Int) = rest.nextBits(bitCount)
                    override fun nextInt(until: Int) = if (until == 100) 0 else rest.nextInt(until)
                })
            }

        val won = assertNotNull(tenth.won)
        assertNull(won.money)
        assertEquals((missing - won.itemId).toSet(), assertNotNull(tenth.standing.options).toSet())
    }

    @Test
    fun `an option won meanwhile gives its place to another one`() = inTransaction {
        val options = assertNotNull(win(10).standing.options)
        giveObject(1, options[0])

        val now = assertNotNull(rareStanding(1, unlucky).options)

        assertEquals(options.drop(1), now.drop(1))
        assertFalse(now[0] in options)
        assertEquals(ChooseBattleRareResult.NotAnOption, chooseRare(1, options[0], prices, unlucky))
    }

    @Test
    fun `with every rare item owned the tenth win pays 10000`() = inTransaction {
        own(HeldItemCatalog.RARE_IDS)
        assertEquals(RareStanding(10, emptyList()), win(10).standing)
        assertEquals(ChooseBattleRareResult.NotAnOption, chooseRare(1, "leftovers", prices, unlucky))

        val chosen = assertIs<ChooseBattleRareResult.Chosen>(chooseRare(1, null, prices, unlucky))

        assertEquals(ChosenRare(null, 10_000), chosen.rare)
        assertEquals(10_000, walletOf(1).pokedollars)
        assertEquals(ChooseBattleRareResult.NonePending, chooseRare(1, null, prices, unlucky))
        assertEquals(10_000, walletOf(1).pokedollars)
    }

    @Test
    fun `nothing that was not offered can be chosen, nor anything twice`() = inTransaction {
        assertEquals(ChooseBattleRareResult.NonePending, chooseRare(1, "leftovers", prices, unlucky))
        val options = assertNotNull(win(10).standing.options)
        for (item in listOf(HeldItemCatalog.RARE_IDS.first { it !in options }, "charcoal", "nothing", null)) {
            assertEquals(ChooseBattleRareResult.NotAnOption, chooseRare(1, item, prices, unlucky))
        }
        assertEquals(emptySet(), ownedObjectsOf(1))

        assertIs<ChooseBattleRareResult.Chosen>(chooseRare(1, options[0], prices, unlucky))
        assertEquals(ChooseBattleRareResult.NonePending, chooseRare(1, options[0], prices, unlucky))
        assertEquals(ChooseBattleRareResult.NonePending, chooseRare(1, options[1], prices, unlucky))
        assertEquals(setOf(options[0]), ownedObjectsOf(1))
    }

    @Test
    fun `two pending ones are chosen one after the other`() = inTransaction {
        win(20)
        val first = assertNotNull(rareStanding(1, unlucky).options)

        val chosen = assertIs<ChooseBattleRareResult.Chosen>(chooseRare(1, first[0], prices, unlucky))

        val second = assertNotNull(chosen.standing.options)
        assertFalse(first[0] in second)
        val last = assertIs<ChooseBattleRareResult.Chosen>(chooseRare(1, second[0], prices, unlucky))
        assertEquals(RareStanding(10, null), last.standing)
        assertEquals(setOf(first[0], second[0]), ownedObjectsOf(1))
    }
}
