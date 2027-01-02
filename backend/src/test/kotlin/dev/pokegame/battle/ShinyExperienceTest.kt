package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.items.GlobalItem
import dev.pokegame.items.GlobalItem.EXP_SHARE
import dev.pokegame.items.GlobalItem.LUCKY_EGG
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.earnedReputation
import kotlin.test.Test
import kotlin.test.assertEquals

/** What the upgrades of the shiny shop change in the engine: Exp. Share Plus, Early growth and Fame */
class ShinyExperienceTest {
    private val charmander = pokemon(CHARMANDER, 15, "scratch")
    private val squirtle = pokemon(SQUIRTLE, 30, "tackle")
    private val plus = ExperienceUpgrades(sharePercent = 100)
    private val early = ExperienceUpgrades(earlyMultiplier = 2, earlyUntilLevel = 20)

    private fun gained(upgrades: ExperienceUpgrades, vararg own: GlobalItem, rivalLevel: Int = 12): List<Pair<Int, Int>> {
        val rules = TRAINER.withGlobalItems(own.toSet()).withUpgrades(upgrades)
        val rival = listOf(pokemon(RATTATA, rivalLevel, "splash"))
        val state = BattleEngine.start(listOf(charmander, squirtle), rival, rules, Unlucky()).state
        return state.withRival { it.copy(hp = 1) }.turn().all<Experience>().map { it.index to it.amount }
    }

    private fun usual(level: Int, multipliers: ExperienceMultipliers = ExperienceMultipliers(), rivalLevel: Int = 12) =
        experienceFor(Pokedex.species(RATTATA).baseExperience, rivalLevel, level, multipliers)

    @Test
    fun `the Exp Share Plus gives all of it to who has not fought, only with the Exp Share on`() {
        val half = ExperienceMultipliers(share = 0.5)

        assertEquals(listOf(0 to usual(15), 1 to usual(30, half)), gained(ExperienceUpgrades(), EXP_SHARE))
        assertEquals(listOf(0 to usual(15), 1 to usual(30)), gained(plus, EXP_SHARE))
        assertEquals(listOf(0 to usual(15)), gained(plus))
    }

    @Test
    fun `it goes with the Lucky Egg, and the sum is rounded once`() {
        val egg = ExperienceMultipliers(luckyEgg = 1.5)

        assertEquals(listOf(0 to usual(15, egg), 1 to usual(30, egg)), gained(plus, EXP_SHARE, LUCKY_EGG))
    }

    @Test
    fun `Early growth doubles what those below level 20 get, and nothing of who is past it`() {
        val doubled = ExperienceMultipliers(other = 2.0)

        assertEquals(listOf(0 to usual(15, doubled), 1 to usual(30, ExperienceMultipliers(share = 0.5))), gained(early, EXP_SHARE))
    }

    @Test
    fun `only what is gained before level 20 counts twice`() {
        val growth = EarlyGrowth(2, missing = 100)

        assertEquals(80.0, growth.of(40.0))
        assertEquals(100.0, growth.of(50.0))
        // 50 of the 70 fill the 100 that were missing, and the other 20 count once
        assertEquals(120.0, growth.of(70.0))
        assertEquals(70.0, EarlyGrowth(2, missing = 0).of(70.0))
    }

    @Test
    fun `what crosses level 20 is doubled up to it, and never gives less for gaining more`() {
        val totals = Pokedex.experienceTotals(CHARMANDER)
        val experience = totals[19] - totals[18] - 10
        val beaten = Defeated(RATTATA, 40)
        val plain = experienceGained(CHARMANDER, 19, experience, beaten, ExperienceMultipliers(), ExperienceUpgrades())

        val amount = experienceGained(CHARMANDER, 19, experience, beaten, ExperienceMultipliers(), early)

        assertEquals(plain + 5, amount)
        // Past it there is nothing to double
        val past = experienceGained(CHARMANDER, 20, 0, beaten, ExperienceMultipliers(), early)
        assertEquals(experienceGained(CHARMANDER, 20, 0, beaten, ExperienceMultipliers(), ExperienceUpgrades()), past)
    }

    @Test
    fun `Fame adds a quarter on top of what is multiplied, rounded up once`() {
        val four = ReputationBoost(40, 20, false)

        assertEquals(500, earnedReputation(100, four, bonusPercent = 25))
        assertEquals(125, earnedReputation(100, null, bonusPercent = 25))
        // 21 × 1.5 × 1.25 = 39.375, not 32 × 1.25
        assertEquals(40, earnedReputation(21, ReputationBoost(15, 0, false), bonusPercent = 25))
        // A quarter, as in the arcade: 10 / 4 × 1.5 × 1.25 = 4.6875
        assertEquals(5, earnedReputation(10, ReputationBoost(15, 0, false), 4, 25))
    }

    @Test
    fun `the Golden streak goes twice as far at the same pace`() {
        val usual = StreakBonus(5, 50)
        val golden = usual.copy(maxBonus = 100)

        assertEquals(listOf(15, 50, 50), listOf(3, 12, 40).map { usual.of(it) })
        assertEquals(listOf(15, 60, 100), listOf(3, 12, 40).map { golden.of(it) })
    }
}
