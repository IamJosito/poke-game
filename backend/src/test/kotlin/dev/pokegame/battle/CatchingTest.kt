package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.BallThrown
import dev.pokegame.battle.BattleEvent.Ended
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.captures.NewPokemon
import kotlin.math.abs
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class CatchingTest : DuelTest() {
    private val wild = BattleRules(OpponentKind.WILD, canFlee = true, catching = CatchRules())

    private fun meet(rival: NewPokemon, player: NewPokemon = plain(charizard, "splash", "tackle"), rules: BattleRules = wild) =
        teams(listOf(player), listOf(rival), rules)

    private fun BattleState.throwing(
        ball: String = "poke-ball",
        quality: ThrowQuality = ThrowQuality.NORMAL,
        rival: String = "splash",
        random: Random = Unlucky(),
    ) = BattleEngine.playTurn(this, Action.ThrowBall(ball, quality), Action.UseMove(rival), random)

    /** Every check of the ball fails, or passes */
    private class Rolls(private val roll: Double) : Random() {
        override fun nextBits(bitCount: Int) = 0
        override fun nextInt(until: Int) = until - 1
        override fun nextDouble() = roll
    }

    private fun percent(rate: Int, hp: Int, quality: ThrowQuality = ThrowQuality.NORMAL) =
        Math.round(catchChance(rate, hp, 100, quality) * 1000) / 10.0

    @Test
    fun `the fewer HP it has the easier it is to catch`() {
        // Common (190), rare (45) and legendary (3), with all, half, a tenth and a hundredth of the HP
        assertEquals(listOf(32.1, 68.7, 83.1, 85.3), listOf(100, 50, 10, 1).map { percent(190, it) })
        assertEquals(listOf(10.9, 29.2, 41.2, 43.6), listOf(100, 50, 10, 1).map { percent(45, it) })
        assertEquals(listOf(1.4, 4.2, 6.4, 6.9), listOf(100, 50, 10, 1).map { percent(3, it) })
    }

    @Test
    fun `a better throw is easier to catch with, and one that misses never does`() {
        val chances = ThrowQuality.entries.map { percent(45, 50, it) }
        assertEquals(0.0, chances.first())
        assertEquals(chances.sorted().distinct(), chances)
    }

    @Test
    fun `the balls catch as often as the chance says`() {
        val rattata = meet(plain(RATTATA, "splash"))
        val random = Random(5)
        fun rate(state: BattleState) = (1..2000).count { state.throwing(random = random).state.outcome == Outcome.CAUGHT } / 2000.0
        val hp = rattata.rival.current.stats.hp

        val whole = rate(rattata)
        val weak = rate(rattata.withRival { it.copy(hp = 1) })

        assertTrue(abs(whole - catchChance(255, hp, hp, ThrowQuality.NORMAL)) < 0.04, "$whole")
        assertTrue(abs(weak - catchChance(255, 1, hp, ThrowQuality.NORMAL)) < 0.04, "$weak")
        assertTrue(weak > whole * 2)
    }

    @Test
    fun `a ball that fails costs the turn and the wild one attacks`() {
        val state = meet(plain(GEODUDE, "tackle"))

        val result = state.throwing(rival = "tackle", random = Rolls(0.999))

        assertEquals(BallThrown("poke-ball", 0, false), result.events.first())
        assertEquals(listOf(foe), result.all<MoveUsed>().map { it.side })
        assertTrue(result.mine.hp < result.mine.stats.hp)
        assertEquals(Phase.CHOOSING, result.state.phase)
        assertEquals(state.turn + 1, result.state.turn)
        // So does one that does not even hit it, whatever the ball is
        val missed = state.throwing("master-ball", ThrowQuality.MISSED, "tackle", Rolls(0.0))
        assertEquals(BallThrown("master-ball", 0, false), missed.events.first())
        assertEquals(listOf(foe), missed.all<MoveUsed>().map { it.side })
    }

    @Test
    fun `catching it ends the battle before it attacks, with the experience of beating it and no rewards`() {
        val state = meet(plain(GEODUDE, "tackle"), plain(charizard, "earthquake"))

        val caught = state.throwing(rival = "tackle", random = Rolls(0.0))
        val beaten = state.withRival { it.copy(hp = 1) }.play("earthquake", "tackle")

        assertEquals(BallThrown("poke-ball", 3, true), caught.events.first())
        assertEquals(Outcome.CAUGHT, caught.state.outcome)
        assertEquals(Phase.ENDED, caught.state.phase)
        assertEquals(Ended(Outcome.CAUGHT), caught.events.last())
        assertEquals(beaten.all<Experience>(), caught.all<Experience>())
        assertEquals(1, caught.all<Experience>().size)
        assertTrue(caught.all<MoveUsed>().isEmpty())
        assertTrue(caught.all<Rewards>().isEmpty())
        // Beaten, it pays the reputation but no money
        assertEquals(listOf(0), beaten.all<Rewards>().map { it.money })
        assertTrue(beaten.all<Rewards>().single().reputation > 0)
    }

    @Test
    fun `not even Pay Day finds money against one that can be caught`() {
        val won = meet(plain(GEODUDE, "splash"), plain(charizard, "pay-day"))
            .withRival { it.copy(hp = 1) }.play("pay-day")

        assertEquals(Outcome.WON, won.state.outcome)
        assertEquals(0, won.all<Rewards>().single().money)
    }

    @Test
    fun `a Master Ball that hits always catches`() {
        val mewtwo = meet(plain(150, "splash"))
        assertEquals(Outcome.CAUGHT, mewtwo.throwing("master-ball", random = Rolls(0.999)).state.outcome)
        assertEquals(null, mewtwo.throwing("ultra-ball", random = Rolls(0.999)).state.outcome)
    }

    @Test
    fun `no ball can be thrown at who is not wild, in the arcade, at a friend nor of a kind that does not exist`() {
        val arcade = BattleRules(OpponentKind.WILD, canFlee = true)
        val rat = plain(RATTATA, "splash")
        for (rules in listOf(TRAINER, TRAINER.copy(catching = CatchRules()), arcade)) {
            assertFailsWith<IllegalArgumentException> { meet(rat, rules = rules).throwing("master-ball") }
        }
        assertFailsWith<IllegalArgumentException> { meet(rat).throwing("fast-food-ball") }
        val friend = meet(rat, rules = versusRules(experience = false))
        assertFalse(BattleEngine.allows(friend, me, Action.ThrowBall("poke-ball", ThrowQuality.NORMAL)))
    }

    @Test
    fun `a ball cannot be thrown at who is out of sight, but it can while it only gets ready`() {
        val digger = meet(plain(GEODUDE, "dig", "splash")).play("splash", "dig").state
        assertEquals("dig", hidingMove(digger.rival.current))
        assertFalse(digger.canThrow())
        assertFailsWith<IllegalArgumentException> { digger.throwing("master-ball", rival = "dig") }

        val ready = meet(plain(GEODUDE, "solar-beam", "splash")).play("splash", "solar-beam").state
        assertTrue(ready.canThrow())
        assertEquals(Outcome.CAUGHT, ready.throwing("master-ball", rival = "solar-beam").state.outcome)
    }

    @Test
    fun `a ball is refused, not lost, while the player is in the middle of a move`() {
        val locked = meet(plain(GEODUDE, "splash")).withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "solar-beam")) }
        assertFalse(locked.canThrow())
        assertFailsWith<IllegalArgumentException> { locked.throwing() }
    }

    @Test
    fun `the item goes with it only while it still holds its own`() {
        val state = meet(plain(GEODUDE, "splash").copy(heldItem = "everstone"))
        assertEquals("everstone", state.itemOfCaught())
        assertEquals(null, state.withRival { it.copy(heldItem = null) }.itemOfCaught())
        val swapped = state.withRival { it.copy(heldItem = "charcoal", itemOwner = ItemOwner(me, 0)) }
        assertEquals(null, swapped.itemOfCaught())
    }
}
