package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.battle.BattleEvent.Transformed
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val ABRA = 63
private const val VOLTORB = 100
private const val DITTO = 132

class MoveMechanicsTest {
    private val splash = pokemon(RATTATA, 30, "splash")

    private fun solo(move: String, target: NewPokemon = splash, attacker: Int = CHARMANDER) =
        battle(pokemon(attacker, 30, move), target)

    private fun BattleState.use(move: String, rival: String = "splash", random: Random = Unlucky()) =
        BattleEngine.playTurn(this, Action.UseMove(move), Action.UseMove(rival), random)

    private fun TurnResult.taken(side: SideId) = all<Damage>().filter { it.side == side }

    private fun TurnResult.told(key: MessageKey, side: SideId) = Message(key, side) in events

    /** The damage of one [move] against a Squirtle, after [change] has set the scene */
    private fun dealt(move: String, change: (BattleState) -> BattleState = { it }) =
        change(solo(move, pokemon(SQUIRTLE, 30, "splash"))).use(move).taken(SideId.RIVAL).first().amount

    @Test
    fun `transform copies species, stats, stages, shiny and moves with 5 PP, but not the HP`() {
        val rival = pokemon(SQUIRTLE, 20, "water-gun", "tackle").copy(shiny = true)
        val state = battle(pokemon(DITTO, 30, "transform"), rival).withRival { it.copy(stages = mapOf(Stat.SPEED to 1)) }

        val result = state.use("transform", "water-gun")
        val ditto = result.state.player.current
        val squirtle = result.state.rival.current

        assertEquals(listOf(Transformed(SideId.PLAYER, SQUIRTLE, true)), result.all<Transformed>())
        assertEquals(listOf(BattleMove("water-gun", 5, 5), BattleMove("tackle", 5, 5)), ditto.moves)
        assertEquals(squirtle.types, ditto.types)
        assertEquals(squirtle.stats.copy(hp = state.player.current.stats.hp), ditto.stats)
        assertEquals(squirtle.stages, ditto.stages)
        assertEquals(DITTO, ditto.pokemon.pokemonId)
        assertEquals(30, ditto.pokemon.level)

        val back = ditto.recalled()
        assertNull(back.transformed)
        assertEquals(state.player.current.stats, back.stats)
        assertEquals(listOf("transform"), back.moves.map { it.id })
    }

    @Test
    fun `transform fails against a transformed one, and a level up keeps the copied stats`() {
        val state = battle(pokemon(DITTO, 14, "transform"), pokemon(SQUIRTLE, 12, "tackle"))
        val transformed = state.use("transform", "tackle").state
        val again = transformed.withRival { it.copy(transformed = transformed.player.current.transformed) }
        assertTrue(state.withRival { again.rival.current }.use("transform", "tackle").told(MessageKey.FAILED, SideId.PLAYER))

        val almost = Pokedex.experienceToNext(DITTO, 14, 0) - 1
        val grown = transformed
            .withPlayer { it.copy(pokemon = it.pokemon.copy(experience = almost)) }
            .withRival { it.copy(hp = 1) }
            .use("tackle", "tackle")
            .state.player.current

        assertEquals(15, grown.pokemon.level)
        assertEquals(transformed.player.current.stats.attack, grown.stats.attack)
        assertEquals(Pokedex.stats(DITTO, 15, "hardy", grown.pokemon.points), grown.ownStats)
    }

    @Test
    fun `teleport makes the player choose, then the turn ends on the one that comes in`() {
        val state = BattleEngine.start(
            listOf(pokemon(ABRA, 30, "teleport"), pokemon(SQUIRTLE, 30, "tackle")),
            listOf(splash),
            TRAINER,
        ).state

        val result = state.use("teleport")

        assertEquals(Phase.REPLACING, result.state.phase)
        assertEquals(listOf(SideId.RIVAL, SideId.PLAYER), result.all<MoveUsed>().map { it.side })
        assertTrue(result.all<Switched>().isEmpty())

        val poisoned = result.state.copy(
            player = result.state.player.copy(
                members = result.state.player.members.mapIndexed { index, member ->
                    if (index == 1) member.copy(status = Status.POISON) else member
                },
            ),
        )
        val replaced = BattleEngine.replace(poisoned, 1)

        assertEquals(Switched(SideId.PLAYER, 0, 1), replaced.events.first())
        assertEquals(DamageSource.POISON, replaced.all<Damage>().single().source)
        assertEquals(Phase.CHOOSING, replaced.state.phase)
    }

    @Test
    fun `the rival teleports to another one at once`() {
        val state = BattleEngine.start(
            listOf(pokemon(CHARMANDER, 30, "splash")),
            listOf(pokemon(ABRA, 30, "teleport"), splash),
            TRAINER,
        ).state

        val result = state.use("splash", "teleport")

        assertEquals(listOf(Switched(SideId.RIVAL, 0, 1)), result.all<Switched>())
        assertEquals(Phase.CHOOSING, result.state.phase)
        assertTrue(result.state.rival.current.usedMoves.isEmpty())
    }

    @Test
    fun `without anybody to switch to, teleport cannot be used and it struggles`() {
        val state = solo("teleport", attacker = ABRA)

        assertTrue(state.usableMoves(SideId.PLAYER).isEmpty())
        val result = state.use("struggle")

        assertTrue(MoveUsed(SideId.PLAYER, "struggle") in result.events)
        assertTrue(!result.told(MessageKey.NO_PP, SideId.PLAYER))
        val both = battle(pokemon(CHARMANDER, 30, "teleport", "scratch"), splash)
        assertFailsWith<IllegalArgumentException> { both.use("teleport") }
    }

    @Test
    fun `self-destruct faints the user after its damage, and even against an immune target`() {
        val result = solo("self-destruct", attacker = VOLTORB).use("self-destruct")

        assertTrue(result.taken(SideId.RIVAL).isNotEmpty())
        assertEquals(DamageSource.SELF_DESTRUCT, result.taken(SideId.PLAYER).single().source)
        assertTrue(Fainted(SideId.PLAYER, "self-destruct") in result.events)
        assertEquals(Outcome.LOST, result.state.outcome)

        val immune = solo("explosion", pokemon(GASTLY, 30, "splash"), VOLTORB).use("explosion")
        assertTrue(immune.told(MessageKey.NO_EFFECT, SideId.RIVAL))
        assertEquals(0, immune.state.player.current.hp)
    }

    @Test
    fun `the AI only faints itself to finish or when little is left`() {
        val state = battle(pokemon(CHARMANDER, 80, "scratch"), pokemon(VOLTORB, 10, "self-destruct", "tackle"))

        assertEquals(Action.UseMove("tackle"), BattleAi.action(state, Lucky()))
        assertEquals(Action.UseMove("self-destruct"), BattleAi.action(state.withRival { it.copy(hp = 1) }, Unlucky()))
    }

    @Test
    fun `hyper beam loses the next turn, which is played in the same answer`() {
        val result = solo("hyper-beam", pokemon(GEODUDE, 60, "splash"))
            .withPlayer { it.copy(stages = mapOf(Stat.ACCURACY to 6)) }
            .use("hyper-beam")

        assertTrue(result.told(MessageKey.RECHARGING, SideId.PLAYER))
        assertEquals(3, result.state.turn)
        assertEquals(2, result.all<MoveUsed>().count { it.side == SideId.RIVAL })
        assertNull(result.state.player.current.lock)
    }

    @Test
    fun `charging moves hit the turn after, out of reach underground`() {
        val result = solo("dig", pokemon(RATTATA, 20, "tackle")).use("dig", "tackle")

        assertTrue(result.told(MessageKey.DUG_UNDERGROUND, SideId.PLAYER))
        assertEquals(MoveUsed(SideId.PLAYER, "dig"), result.all<MoveUsed>().single { it.side == SideId.PLAYER })
        // The faster Charmander digs first, so the Tackle of that turn misses
        assertEquals(listOf(Missed(SideId.RIVAL)), result.all<Missed>())
        assertEquals(9, result.state.player.current.moves.single().pp)
        assertTrue(solo("solar-beam").use("solar-beam").told(MessageKey.CHARGING_SOLAR_BEAM, SideId.PLAYER))
    }

    @Test
    fun `a digging one that cannot move comes back up and loses the move`() {
        val state = solo("dig", pokemon(RATTATA, 5, "earthquake"))
            .withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "dig"), status = Status.FREEZE) }

        val result = state.use("dig", "earthquake")

        assertTrue(result.told(MessageKey.SURFACED, SideId.PLAYER))
        assertNull(result.state.player.current.lock)
    }

    @Test
    fun `rampages go on by themselves and leave the user confused`() {
        val result = solo("thrash", pokemon(GEODUDE, 80, "splash")).use("thrash", random = Unlucky())

        assertEquals(3, result.all<MoveUsed>().count { it.side == SideId.PLAYER })
        assertTrue(StatusApplied(SideId.PLAYER, Status.CONFUSION) in result.events)
    }

    @Test
    fun `rollout doubles each time and stops when the target faints`() {
        val result = solo("rollout", pokemon(GEODUDE, 80, "splash"))
            .withPlayer { it.copy(stages = mapOf(Stat.ACCURACY to 6)) }
            .use("rollout")
        val amounts = result.taken(SideId.RIVAL).map { it.amount }

        assertEquals(5, amounts.size)
        assertTrue(amounts[4] > amounts[0] * 8)
    }

    @Test
    fun `nobody sleeps during an uproar`() {
        val state = solo("uproar", pokemon(GEODUDE, 80, "splash")).withRival { it.copy(status = Status.SLEEP, statusTurns = 3) }

        val result = state.use("uproar")

        assertNull(result.state.rival.current.status)
        assertEquals(3, result.all<MoveUsed>().count { it.side == SideId.PLAYER })
    }

    @Test
    fun `trapping moves stop switches and hurt until they let go`() {
        val state = BattleEngine.start(
            listOf(pokemon(CHARMANDER, 30, "splash"), pokemon(SQUIRTLE, 30, "tackle")),
            listOf(pokemon(RATTATA, 30, "wrap")),
            TRAINER,
        ).state.withRival { it.copy(stages = mapOf(Stat.ACCURACY to 6)) }

        val trapped = state.use("splash", "wrap")

        assertTrue(trapped.told(MessageKey.TRAPPED, SideId.PLAYER))
        assertEquals(DamageSource.TRAP, trapped.taken(SideId.PLAYER).last().source)
        assertTrue(trapped.state.player.current.trapped)
        assertFailsWith<IllegalArgumentException> {
            BattleEngine.playTurn(trapped.state, Action.Switch(1), Action.UseMove("wrap"))
        }
        val last = trapped.state.withPlayer { it.copy(trapTurns = 1) }
            .withRival { it.copy(moves = listOf(BattleMove("splash", 1, 1))) }
        assertTrue(last.use("splash").told(MessageKey.TRAP_ENDED, SideId.PLAYER))
        val spun = trapped.state.withPlayer { it.copy(moves = listOf(BattleMove("rapid-spin", 1, 1))) }
        assertTrue(spun.use("rapid-spin", "wrap").told(MessageKey.FREED_BY_SPIN, SideId.PLAYER))
    }

    @Test
    fun `jump kicks hurt the user when they do not hit, and wave crash recoils`() {
        val crash = solo("high-jump-kick", pokemon(GASTLY, 30, "splash")).use("high-jump-kick")
        assertEquals(DamageSource.CRASH, crash.taken(SideId.PLAYER).single().source)
        assertEquals(crash.state.player.current.stats.hp / 2, crash.taken(SideId.PLAYER).single().amount)

        val recoil = solo("wave-crash").use("wave-crash")
        assertEquals(DamageSource.RECOIL, recoil.taken(SideId.PLAYER).single().source)
        assertTrue(StatusApplied(SideId.RIVAL, Status.CONFUSION) in solo("axe-kick", pokemon(SQUIRTLE, 80, "splash")).use("axe-kick", random = Lucky()).events)
    }

    @Test
    fun `some moves hit harder when something is going on`() {
        assertTrue(dealt("hex") { it.withRival { r -> r.copy(status = Status.PARALYSIS) } } > dealt("hex") * 3 / 2)
        assertTrue(dealt("brine") { it.withRival { r -> r.copy(hp = r.stats.hp / 2) } } > dealt("brine") * 3 / 2)
        assertTrue(dealt("stored-power") { it.withPlayer { p -> p.copy(stages = mapOf(Stat.SPEED to 2)) } } > dealt("stored-power"))
        assertTrue(dealt("rage-fist") { it.withPlayer { p -> p.copy(timesHit = 2) } } > dealt("rage-fist"))
        assertTrue(dealt("stomp") { it.withRival { r -> r.copy(volatiles = setOf(Volatile.MINIMIZED)) } } > dealt("stomp"))
        assertTrue(dealt("thunder-shock") { it.withPlayer { p -> p.copy(volatiles = setOf(Volatile.CHARGED)) } } > dealt("thunder-shock"))
        assertTrue(dealt("retaliate") { it.copy(faintTurns = mapOf(SideId.PLAYER to 1)) } > dealt("retaliate"))
        assertTrue(dealt("stomping-tantrum") { it.withPlayer { p -> p.copy(lastFailed = true) } } > dealt("stomping-tantrum"))
    }

    @Test
    fun `some moves fail unless their condition is met`() {
        fun fails(move: String, change: (BattleState) -> BattleState = { it }) =
            change(solo(move)).use(move).told(MessageKey.FAILED, SideId.PLAYER)

        assertTrue(!fails("fake-out"))
        assertTrue(fails("fake-out") { it.withPlayer { p -> p.copy(acted = true) } })
        assertTrue(fails("dream-eater"))
        assertTrue(fails("snore"))
        assertTrue(fails("last-resort"))
        assertTrue(fails("sucker-punch"))
        assertTrue(solo("focus-punch", pokemon(RATTATA, 30, "tackle")).use("focus-punch", "tackle")
            .told(MessageKey.LOST_FOCUS, SideId.PLAYER))
        val asleep = solo("snore").withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }.use("snore")
        assertTrue(asleep.taken(SideId.RIVAL).isNotEmpty())
    }

    @Test
    fun `the other special moves do their own thing`() {
        val swipe = solo("false-swipe").withRival { it.copy(hp = 2) }.use("false-swipe")
        assertEquals(1, swipe.state.rival.current.hp)

        val stung = solo("fell-stinger").withRival { it.copy(hp = 1) }.use("fell-stinger")
        assertEquals(listOf(StatChanged(SideId.PLAYER, Stat.ATTACK, 3, 3)), stung.all<StatChanged>())

        val smog = solo("clear-smog").withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) }.use("clear-smog")
        assertTrue(smog.state.rival.current.stages.isEmpty())

        val bird = pokemon(16, 30, "splash")
        assertTrue(solo("smack-down", bird).use("smack-down").told(MessageKey.GROUNDED, SideId.RIVAL))
        assertEquals(1, solo("storm-throw").use("storm-throw").all<Critical>().size)
        assertTrue(dealt("freeze-dry") > 0)

        val coins = solo("pay-day").withRival { it.copy(hp = 1) }.use("pay-day")
        assertEquals(150, coins.state.coins)
        assertEquals(rewards(coins.state.copy(coins = 0)).money + 150, coins.all<BattleEvent.Rewards>().single().money)
    }

    @Test
    fun `dragon tail drags another one out, which does not move`() {
        val state = BattleEngine.start(
            listOf(pokemon(CHARMANDER, 30, "dragon-tail")),
            listOf(splash, splash),
            TRAINER,
        ).state.withPlayer { it.copy(stages = mapOf(Stat.ACCURACY to 6)) }

        val result = state.use("dragon-tail")

        assertEquals(listOf(Switched(SideId.RIVAL, 0, 1)), result.all<Switched>())
        assertTrue(result.told(MessageKey.DRAGGED_OUT, SideId.RIVAL))
    }

    @Test
    fun `future sight strikes two turns later`() {
        val first = solo("future-sight", pokemon(GEODUDE, 80, "splash")).use("future-sight")
        assertTrue(first.told(MessageKey.FUTURE_SIGHT_USED, SideId.PLAYER))
        assertTrue(first.state.use("future-sight").told(MessageKey.FAILED, SideId.PLAYER))

        val later = first.state.use("future-sight").state.use("future-sight")

        assertTrue(later.told(MessageKey.FUTURE_SIGHT_HIT, SideId.RIVAL))
        assertTrue(later.taken(SideId.RIVAL).isNotEmpty())
    }

    @Test
    fun `stockpile stops at three and roost takes the flying type for the turn`() {
        val full = solo("stockpile").withPlayer { it.copy(stockpile = 3) }.use("stockpile")
        assertTrue(full.told(MessageKey.FAILED, SideId.PLAYER))

        val roosting = combatant(pokemon(16, 30, "roost")).copy(volatiles = setOf(Volatile.ROOSTING))
        assertEquals(listOf("normal"), roosting.types)
        val rested = solo("roost").withPlayer { it.copy(hp = 1) }.use("roost")
        assertNotNull(rested.all<BattleEvent.Heal>().singleOrNull())
        assertTrue(rested.state.player.current.volatiles.isEmpty())
    }

    @Test
    fun `Sucker Punch fails against one that has already lost its turn`() {
        fun used(status: Status?) = battle(pokemon(GEODUDE, 50, "sucker-punch"), pokemon(6, 50, "quick-attack"))
            .withRival { it.copy(status = status) }.turn(Always(0))
        // Too paralysed to use its Quick Attack, although it was before
        val lost = used(Status.PARALYSIS)
        assertTrue(BattleEvent.Message(MessageKey.PARALYZED, SideId.RIVAL) in lost.events)
        assertTrue(BattleEvent.Message(MessageKey.FAILED, SideId.PLAYER) in lost.events)
        val slower = battle(pokemon(6, 50, "sucker-punch"), pokemon(GEODUDE, 50, "tackle")).turn()
        assertTrue(slower.all<BattleEvent.Damage>().any { it.side == SideId.RIVAL })
    }
}
