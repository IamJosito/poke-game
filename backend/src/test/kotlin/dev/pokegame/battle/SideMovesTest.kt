package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.RoomChanged
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val EKANS = 23
private const val ZUBAT = 41
private const val MAGNEMITE = 81
private const val CHARIZARD = 6
private const val PIDGEOTTO = 17

private val ME = SideId.PLAYER
private val FOE = SideId.RIVAL

private fun with(ability: String, id: Int, vararg moves: String): NewPokemon =
    pokemon(id, 50, *moves).copy(ability = ability)

private fun plain(id: Int, vararg moves: String) = with(NO_ABILITY, id, *moves)

/** The rolls given first, and then the highest ones */
private class Rolls(vararg rolls: Int) : Random() {
    private val left = rolls.toMutableList()
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int): Int = (left.removeFirstOrNull() ?: (until - 1)).coerceAtMost(until - 1)
}

class SideMovesTest {
    private fun teams(player: List<NewPokemon>, rival: List<NewPokemon>, rules: BattleRules = TRAINER) =
        BattleEngine.start(player, rival, rules, Unlucky()).state

    private fun duel(player: NewPokemon, rival: NewPokemon = plain(RATTATA, "growth")) =
        teams(listOf(player), listOf(rival))

    private fun BattleState.play(player: String, rival: String = "growth", random: Random = Unlucky()) =
        BattleEngine.playTurn(this, Action.UseMove(player), Action.UseMove(rival), random)

    private fun BattleState.withBarrier(side: SideId, barrier: Barrier) =
        copy(sides = sides + (side to side(side).copy(barriers = side(side).barriers + (barrier to barrier.turns))))

    private fun BattleState.withHazard(side: SideId, hazard: Hazard, layers: Int = 1) =
        copy(sides = sides + (side to side(side).copy(hazards = side(side).hazards + (hazard to layers))))

    private fun TurnResult.damageTo(side: SideId) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.sumOf { it.amount }

    private fun TurnResult.failed(side: SideId) = Message(MessageKey.FAILED, side) in events

    /** The player sends out its second one, on [state] */
    private fun BattleState.comeOut(rival: String = "growth") =
        BattleEngine.playTurn(this, Action.Switch(1), Action.UseMove(rival), Unlucky())

    private val moves = arrayOf(
        "reflect",
        "light-screen",
        "safeguard",
        "mist",
        "tailwind",
        "gravity",
        "wonder-room",
        "spikes",
        "toxic-spikes",
        "stealth-rock",
        "sticky-web",
        "growth",
    )

    // Barriers

    @Test
    fun `each barrier lasts its turns, fails while it is up and tells when it ends`() {
        val lasting = mapOf(
            "reflect" to (Barrier.REFLECT to 5),
            "light-screen" to (Barrier.LIGHT_SCREEN to 5),
            "safeguard" to (Barrier.SAFEGUARD to 5),
            "mist" to (Barrier.MIST to 5),
            "tailwind" to (Barrier.TAILWIND to 4),
        )
        for ((move, expected) in lasting) {
            val (barrier, turns) = expected
            var result = duel(plain(SQUIRTLE, *moves)).play(move)
            assertEquals(listOf(BarrierChanged(ME, barrier, BarrierPhase.START)), result.all<BarrierChanged>())
            assertFalse(result.failed(ME))
            assertEquals(mapOf(barrier to turns - 1), result.state.side(ME).barriers)
            assertTrue(result.state.side(FOE).barriers.isEmpty())

            assertTrue(result.state.play(move).failed(ME))
            repeat(turns - 1) {
                assertTrue(barrier in result.state.side(ME).barriers)
                result = result.state.play("growth")
            }
            assertEquals(listOf(BarrierChanged(ME, barrier, BarrierPhase.END)), result.all<BarrierChanged>())
            assertTrue(result.state.side(ME).barriers.isEmpty())
            // And it can be set again
            assertFalse(result.state.play(move).failed(ME))
        }
    }

    @Test
    fun `Reflect halves the physical hits and Light Screen the special ones`() {
        for ((barrier, softened, other) in listOf(
            Triple(Barrier.REFLECT, "tackle", "water-gun"),
            Triple(Barrier.LIGHT_SCREEN, "water-gun", "tackle"),
        )) {
            val bare = duel(plain(SQUIRTLE, "tackle", "water-gun"))
            val guarded = bare.withBarrier(FOE, barrier)
            val hit = guarded.play(softened)
            assertEquals(bare.play(softened).damageTo(FOE) / 2, hit.damageTo(FOE))
            assertEquals(listOf(BarrierChanged(FOE, barrier, BarrierPhase.HOLD)), hit.all<BarrierChanged>())
            // It is told before the HP go
            assertTrue(
                hit.events.indexOf(BarrierChanged(FOE, barrier, BarrierPhase.HOLD)) <
                    hit.events.indexOfFirst { it is Damage },
            )

            val through = guarded.play(other)
            assertEquals(bare.play(other).damageTo(FOE), through.damageTo(FOE))
            assertTrue(through.all<BarrierChanged>().isEmpty())
        }
    }

    @Test
    fun `a barrier guards whoever comes out, and tells itself once however many hits there are`() {
        val state = teams(
            listOf(plain(SQUIRTLE, "growth"), plain(SQUIRTLE, "growth")),
            listOf(plain(RATTATA, "double-kick")),
        )
        val bare = state.comeOut("double-kick")
        val guarded = state.withBarrier(ME, Barrier.REFLECT).comeOut("double-kick")
        assertEquals(2, guarded.all<Damage>().size)
        assertEquals(bare.all<Damage>().map { it.amount / 2 }, guarded.all<Damage>().map { it.amount })
        assertEquals(1, guarded.all<BarrierChanged>().size)
    }

    @Test
    fun `critical hits, Infiltrator and fixed damage go through the screens`() {
        val critical = duel(plain(SQUIRTLE, "storm-throw"))
        val hit = critical.withBarrier(FOE, Barrier.REFLECT).play("storm-throw")
        assertEquals(listOf(Critical(FOE)), hit.all<Critical>())
        assertEquals(critical.play("storm-throw").damageTo(FOE), hit.damageTo(FOE))
        assertTrue(hit.all<BarrierChanged>().isEmpty())

        val infiltrator = duel(with("infiltrator", ZUBAT, "bite", "water-gun"))
        val screened = infiltrator.withBarrier(FOE, Barrier.REFLECT).withBarrier(FOE, Barrier.LIGHT_SCREEN)
        for (move in listOf("bite", "water-gun")) {
            assertEquals(infiltrator.play(move).damageTo(FOE), screened.play(move).damageTo(FOE))
        }

        val fixed = duel(plain(SQUIRTLE, "seismic-toss")).withBarrier(FOE, Barrier.REFLECT).play("seismic-toss")
        assertEquals(50, fixed.damageTo(FOE))
    }

    @Test
    fun `the screens soften Struggle and Future Sight, but not the hit of confusion`() {
        val empty = duel(plain(SQUIRTLE, "tackle"))
            .withPlayer { it.copy(moves = it.moves.map { move -> move.copy(pp = 0) }) }
        assertEquals(
            empty.play("struggle").damageTo(FOE) / 2,
            empty.withBarrier(FOE, Barrier.REFLECT).play("struggle").damageTo(FOE),
        )

        val foreseen = duel(plain(SQUIRTLE, "growth")).copy(futures = mapOf(FOE to FutureSight(1, 0)))
        val softened = foreseen.withBarrier(FOE, Barrier.LIGHT_SCREEN).play("growth")
        assertEquals(foreseen.play("growth").damageTo(FOE) / 2, softened.damageTo(FOE))
        assertEquals(BarrierPhase.HOLD, softened.all<BarrierChanged>().single().phase)

        val confused = duel(plain(SQUIRTLE, "tackle")).withPlayer { it.copy(confusion = 3) }
        fun BattleState.own() = play("tackle", random = Lucky()).all<Damage>().single { it.side == ME }.amount
        assertEquals(confused.own(), confused.withBarrier(ME, Barrier.REFLECT).own())
    }

    @Test
    fun `Brick Break takes down the screens before it hits, unless it does nothing`() {
        val bare = duel(plain(SQUIRTLE, "brick-break"))
        val screened = bare.withBarrier(FOE, Barrier.REFLECT)
            .withBarrier(FOE, Barrier.LIGHT_SCREEN)
            .withBarrier(FOE, Barrier.SAFEGUARD)
        val result = screened.play("brick-break")
        assertEquals(
            listOf(
                BarrierChanged(FOE, Barrier.REFLECT, BarrierPhase.BROKEN),
                BarrierChanged(FOE, Barrier.LIGHT_SCREEN, BarrierPhase.BROKEN),
            ),
            result.all<BarrierChanged>(),
        )
        assertEquals(setOf(Barrier.SAFEGUARD), result.state.side(FOE).barriers.keys)
        assertEquals(bare.play("brick-break").damageTo(FOE), result.damageTo(FOE))

        val ghost = duel(plain(SQUIRTLE, "brick-break"), plain(GASTLY, "growth")).withBarrier(FOE, Barrier.REFLECT)
        assertTrue(Barrier.REFLECT in ghost.play("brick-break").state.side(FOE).barriers)
    }

    @Test
    fun `Safeguard keeps off the statuses of the other side, and only tells it of status moves`() {
        val state = duel(plain(PIKACHU, "thunder-wave", "confuse-ray", "thunder-shock"))
        val guarded = state.withBarrier(FOE, Barrier.SAFEGUARD)
        for (move in listOf("thunder-wave", "confuse-ray")) {
            assertEquals(1, state.play(move, random = Rolls(0, 0)).all<StatusApplied>().size)
            val result = guarded.play(move, random = Rolls(0, 0))
            assertTrue(result.all<StatusApplied>().isEmpty())
            val held = BarrierChanged(FOE, Barrier.SAFEGUARD, BarrierPhase.HOLD)
            assertEquals(listOf(held), result.all<BarrierChanged>())
            assertFalse(result.failed(ME))
        }
        val shocked = guarded.play("thunder-shock", random = Lucky())
        assertTrue(shocked.all<StatusApplied>().isEmpty())
        assertTrue(shocked.all<BarrierChanged>().isEmpty())

        val infiltrator = duel(with("infiltrator", PIKACHU, "thunder-wave")).withBarrier(FOE, Barrier.SAFEGUARD)
        assertEquals(Status.PARALYSIS, infiltrator.play("thunder-wave", random = Lucky()).state.rival.current.status)
    }

    @Test
    fun `Safeguard also stops abilities, but not what one does to itself`() {
        val static = duel(plain(SQUIRTLE, "tackle"), with("static", RATTATA, "growth"))
        assertEquals(Status.PARALYSIS, static.play("tackle", random = Lucky()).state.player.current.status)
        val guarded = static.withBarrier(ME, Barrier.SAFEGUARD).play("tackle", random = Lucky())
        assertNull(guarded.state.player.current.status)
        assertTrue(guarded.all<Ability>().isEmpty())

        val raging = duel(plain(SQUIRTLE, "outrage")).withBarrier(ME, Barrier.SAFEGUARD)
            .withPlayer { it.copy(lock = Lock(LockKind.RAMPAGE, "outrage", 1)) }
        assertTrue(raging.play("outrage").state.player.current.confusion > 0)
    }

    @Test
    fun `Mist keeps the other side from lowering the stats, Intimidate included`() {
        val state = duel(plain(SQUIRTLE, "growl", "bubble-beam"), plain(RATTATA, "splash"))
        val misty = state.withBarrier(FOE, Barrier.MIST)
        assertEquals(-1, state.play("growl", "splash").all<StatChanged>().single().change)
        val result = misty.play("growl", "splash")
        assertTrue(result.all<StatChanged>().isEmpty())
        assertEquals(listOf(BarrierChanged(FOE, Barrier.MIST, BarrierPhase.HOLD)), result.all<BarrierChanged>())
        // Those of the additional effects are not told
        val bubbles = misty.play("bubble-beam", "splash", random = Lucky())
        assertTrue(bubbles.all<StatChanged>().none { it.stat == Stat.SPEED })
        assertTrue(bubbles.all<BarrierChanged>().isEmpty())

        val intimidating = teams(
            listOf(plain(SQUIRTLE, "growth"), with("intimidate", EKANS, "growth")),
            listOf(plain(RATTATA, "splash")),
        ).withBarrier(FOE, Barrier.MIST).comeOut("splash")
        assertTrue(intimidating.all<StatChanged>().isEmpty())
        assertEquals(Barrier.MIST, intimidating.all<BarrierChanged>().single().id)

        val infiltrator = duel(with("infiltrator", ZUBAT, "growl"), plain(RATTATA, "splash"))
            .withBarrier(FOE, Barrier.MIST)
            .play("growl", "splash")
        assertEquals(-1, infiltrator.state.rival.current.stage(Stat.ATTACK))
    }

    @Test
    fun `Tailwind doubles the speed of its side`() {
        // Rattata is faster than Squirtle, but not than twice as fast
        val state = duel(plain(SQUIRTLE, "tackle"), plain(RATTATA, "tackle"))
        assertEquals(FOE, state.play("tackle", "tackle").all<MoveUsed>().first().side)
        val windy = state.withBarrier(ME, Barrier.TAILWIND).play("tackle", "tackle")
        assertEquals(ME, windy.all<MoveUsed>().first().side)
    }

    // The whole field

    @Test
    fun `Haze clears the stats of both sides`() {
        val state = duel(plain(SQUIRTLE, "haze"), plain(RATTATA, "tackle"))
            .withPlayer { it.copy(stages = mapOf(Stat.ATTACK to -2)) }
            .withRival { it.copy(stages = mapOf(Stat.ATTACK to 6, Stat.SPEED to -6)) }
        val result = state.play("haze", "tackle")
        assertEquals(1, result.events.count { it == Message(MessageKey.ALL_STATS_CLEARED, ME) })
        assertTrue(result.state.player.current.stages.isEmpty())
        assertTrue(result.state.rival.current.stages.isEmpty())
        // It works also with nothing to clear
        assertFalse(result.state.play("haze", "tackle").failed(ME))
    }

    @Test
    fun `Gravity lasts five turns and brings down everybody, also who comes out later`() {
        val state = teams(
            listOf(plain(GEODUDE, "gravity", "mud-slap", "growth"), plain(PIDGEOTTO, "splash", "tackle")),
            listOf(plain(CHARIZARD, "growth"), with("levitate", GASTLY, "growth")),
        )
        assertEquals(0, state.play("mud-slap").damageTo(FOE))
        var result = state.play("gravity")
        assertEquals(listOf(RoomChanged(Room.GRAVITY, FieldPhase.START)), result.all<RoomChanged>())
        assertTrue(result.state.play("gravity").failed(ME))
        val heavy = result.state
        assertTrue(heavy.play("mud-slap", random = Lucky()).damageTo(FOE) > 0)
        val levitating = BattleEngine.playTurn(heavy, Action.UseMove("mud-slap"), Action.Switch(1), Lucky())
        assertTrue(levitating.damageTo(FOE) > 0)

        val bird = heavy.comeOut().state
        assertFalse(bird.canUse(SideId.PLAYER, 1, bird.player.current.moves.first()))
        repeat(4) { result = result.state.play("growth") }
        assertEquals(listOf(RoomChanged(Room.GRAVITY, FieldPhase.END)), result.all<RoomChanged>())
        assertEquals(0, result.state.play("mud-slap").damageTo(FOE))
    }

    @Test
    fun `Gravity makes moves more accurate and stops the ones that jump`() {
        val fast = duel(plain(RATTATA, "gravity"), plain(SQUIRTLE, "high-jump-kick", "growth"))
        val result = fast.play("gravity", "high-jump-kick")
        assertTrue(Message(MessageKey.GRAVITY_STOPS, FOE, move = "high-jump-kick") in result.events)
        assertTrue(result.all<MoveUsed>().none { it.side == FOE })
        assertEquals(10, result.state.rival.current.moves.first().pp)

        val state = result.state
        val hypnosis = moveOf("hypnosis")
        val usual = checkNotNull(hitChance(hypnosis, fast.player.current, fast.rival.current))
        assertEquals(usual * 6840 / 4096, hitChance(hypnosis, state.player.current, state.rival.current))
    }

    @Test
    fun `Wonder Room swaps the defenses for five turns, and used again closes`() {
        val state = duel(plain(SQUIRTLE, "wonder-room", "tackle", "growth"), plain(GEODUDE, "growth"))
        val stats = state.rival.current.stats
        val swapped = state.withRival {
            it.copy(stats = stats.copy(defense = stats.specialDefense, specialDefense = stats.defense))
        }
        var result = state.play("wonder-room")
        assertEquals(listOf(RoomChanged(Room.WONDER_ROOM, FieldPhase.START)), result.all<RoomChanged>())
        assertTrue(swapped.play("tackle").damageTo(FOE) != state.play("tackle").damageTo(FOE))
        assertEquals(swapped.play("tackle").damageTo(FOE), result.state.play("tackle").damageTo(FOE))

        val closed = result.state.play("wonder-room")
        assertEquals(listOf(RoomChanged(Room.WONDER_ROOM, FieldPhase.END)), closed.all<RoomChanged>())
        assertFalse(closed.failed(ME))
        repeat(4) { result = result.state.play("growth") }
        assertEquals(listOf(RoomChanged(Room.WONDER_ROOM, FieldPhase.END)), result.all<RoomChanged>())
        assertTrue(result.state.rooms.isEmpty())
    }

    // Hazards

    @Test
    fun `each hazard keeps its layers and fails when it has them all`() {
        for ((move, hazard) in HAZARD_MOVES) {
            var state = duel(plain(SQUIRTLE, *moves))
            for (layer in 1..hazard.layers) {
                val result = state.play(move)
                assertEquals(
                    listOf(HazardChanged(FOE, hazard, HazardPhase.START, layer)),
                    result.all<HazardChanged>(),
                )
                state = result.state
            }
            assertEquals(mapOf(hazard to hazard.layers), state.side(FOE).hazards)
            assertTrue(state.play(move).failed(ME))
        }
    }

    private fun incoming(pokemon: NewPokemon) =
        teams(listOf(plain(SQUIRTLE, "growth"), pokemon), listOf(plain(RATTATA, "growth", "splash")))

    @Test
    fun `Spikes hurt more with each layer, and only those on the ground`() {
        val state = incoming(plain(GEODUDE, "growth"))
        val max = state.player.members[1].stats.hp
        for ((layers, part) in listOf(1 to 8, 2 to 6, 3 to 4)) {
            val result = state.withHazard(ME, Hazard.SPIKES, layers).comeOut()
            val damage = result.all<Damage>().single()
            assertEquals(DamageSource.SPIKES, damage.source)
            assertEquals(max / part, damage.amount)
            // They stay for the next one
            assertEquals(layers, result.state.side(ME).hazards[Hazard.SPIKES])
        }
        for (flying in listOf(plain(PIDGEOTTO, "growth"), with("levitate", GASTLY, "growth"))) {
            assertTrue(incoming(flying).withHazard(ME, Hazard.SPIKES, 3).comeOut().all<Damage>().isEmpty())
        }
        val guarded = incoming(with("magic-guard", GEODUDE, "growth")).withHazard(ME, Hazard.SPIKES, 3)
        assertTrue(guarded.comeOut().all<Damage>().isEmpty())
        assertTrue(state.withHazard(FOE, Hazard.SPIKES, 3).comeOut().all<Damage>().isEmpty())
    }

    @Test
    fun `Stealth Rock hurts by the types, in the air too`() {
        for ((id, eighths) in listOf(CHARIZARD to 4.0, RATTATA to 1.0, PIDGEOTTO to 2.0, GEODUDE to 0.5)) {
            val state = incoming(plain(id, "growth")).withHazard(ME, Hazard.STEALTH_ROCK)
            val max = state.player.members[1].stats.hp
            val damage = state.comeOut().all<Damage>().single()
            assertEquals(DamageSource.STEALTH_ROCK, damage.source)
            assertEquals((max * eighths / 8).toInt(), damage.amount)
        }
    }

    @Test
    fun `Toxic Spikes poison, badly with two layers, and a Poison type on the ground takes them in`() {
        val state = incoming(plain(GEODUDE, "growth"))
        for ((layers, status) in listOf(1 to Status.POISON, 2 to Status.BAD_POISON)) {
            val result = state.withHazard(ME, Hazard.TOXIC_SPIKES, layers).comeOut()
            assertEquals(listOf(StatusApplied(ME, status, Hazard.TOXIC_SPIKES)), result.all<StatusApplied>())
        }
        val absorbed = incoming(plain(EKANS, "growth")).withHazard(ME, Hazard.TOXIC_SPIKES, 2).comeOut()
        assertEquals(
            listOf(HazardChanged(ME, Hazard.TOXIC_SPIKES, HazardPhase.ABSORBED)),
            absorbed.all<HazardChanged>(),
        )
        assertTrue(absorbed.state.side(ME).hazards.isEmpty())
        assertNull(absorbed.state.player.current.status)

        // Neither those they do not reach nor a Steel type take them away
        for (other in listOf(plain(ZUBAT, "growth"), plain(MAGNEMITE, "growth"))) {
            val result = incoming(other).withHazard(ME, Hazard.TOXIC_SPIKES, 2).comeOut()
            assertNull(result.state.player.current.status)
            assertEquals(2, result.state.side(ME).hazards[Hazard.TOXIC_SPIKES])
        }
        val veiled = state.withHazard(ME, Hazard.TOXIC_SPIKES).withBarrier(ME, Barrier.SAFEGUARD).comeOut()
        assertNull(veiled.state.player.current.status)
        // Synchronize does not give it back
        val synchronized = incoming(with("synchronize", GEODUDE, "growth")).withHazard(ME, Hazard.TOXIC_SPIKES)
        assertNull(synchronized.comeOut().state.rival.current.status)
    }

    @Test
    fun `the hazards go off before the entry ability, which one that faints does not use`() {
        val state = incoming(with("intimidate", EKANS, "growth")).withHazard(ME, Hazard.SPIKES)
        val events = state.comeOut("splash").events
        assertTrue(events.indexOfFirst { it is Damage } < events.indexOfFirst { it is Ability })

        val weak = state.copy(
            player = state.player.copy(
                members = state.player.members.mapIndexed { i, it -> if (i == 1) it.copy(hp = 1) else it },
            ),
        )
        val result = weak.comeOut("splash")
        assertEquals(listOf(Fainted(ME)), result.all<Fainted>())
        assertTrue(result.all<Ability>().isEmpty())
        assertEquals(Phase.REPLACING, result.state.phase)
    }

    private fun BattleState.weaken(side: SideId, vararg indexes: Int): BattleState {
        val team = team(side)
        val members = team.members.mapIndexed { i, it -> if (i in indexes) it.copy(hp = 1) else it }
        val weak = team.copy(members = members)
        return if (side == ME) copy(player = weak) else copy(rival = weak)
    }

    @Test
    fun `who replaces a fainted one may faint of the hazards, and somebody else has to come out`() {
        val state = teams(List(3) { plain(GEODUDE, "growth") }, listOf(plain(RATTATA, "growth")))
            .withHazard(ME, Hazard.SPIKES)
            .weaken(ME, 1, 2)
            .withPlayer { it.copy(hp = 0) }
            .copy(phase = Phase.REPLACING)
        val again = BattleEngine.replace(state, 1, Unlucky())
        assertEquals(Phase.REPLACING, again.state.phase)
        assertEquals(listOf(Fainted(ME)), again.all<Fainted>())
        assertEquals(state.turn, again.state.turn)
        // With nobody left the battle is lost
        val over = BattleEngine.replace(again.state, 2, Unlucky())
        assertEquals(Outcome.LOST, over.state.outcome)
    }

    @Test
    fun `the rival sends out one after another while the hazards knock them out, and may lose by them`() {
        val state = teams(listOf(plain(SQUIRTLE, "tackle")), List(3) { plain(RATTATA, "growth") })
            .withHazard(FOE, Hazard.SPIKES)
        val result = state.weaken(FOE, 0, 1).play("tackle")
        assertEquals(2, result.all<Fainted>().size)
        assertEquals(2, result.state.rival.active)
        assertEquals(Phase.CHOOSING, result.state.phase)
        assertEquals(Outcome.WON, state.weaken(FOE, 0, 1, 2).play("tackle").state.outcome)
    }

    @Test
    fun `Rapid Spin takes the hazards away from its own side when it hits`() {
        val state = duel(plain(SQUIRTLE, "rapid-spin"))
            .withHazard(ME, Hazard.SPIKES, 2)
            .withHazard(ME, Hazard.STEALTH_ROCK)
            .withHazard(FOE, Hazard.SPIKES)
        val result = state.play("rapid-spin")
        assertEquals(
            listOf(
                HazardChanged(ME, Hazard.SPIKES, HazardPhase.END),
                HazardChanged(ME, Hazard.STEALTH_ROCK, HazardPhase.END),
            ),
            result.all<HazardChanged>(),
        )
        assertTrue(result.state.side(ME).hazards.isEmpty())
        assertEquals(1, result.state.side(FOE).hazards[Hazard.SPIKES])

        val ghost = duel(plain(SQUIRTLE, "rapid-spin"), plain(GASTLY, "growth")).withHazard(ME, Hazard.SPIKES)
        assertEquals(1, ghost.play("rapid-spin").state.side(ME).hazards[Hazard.SPIKES])
        val sheer = duel(with("sheer-force", SQUIRTLE, "rapid-spin")).withHazard(ME, Hazard.SPIKES)
        assertEquals(1, sheer.play("rapid-spin").state.side(ME).hazards[Hazard.SPIKES])
    }

    // Guards

    @Test
    fun `Protect and Detect stop what is aimed at their user, damage and statuses`() {
        for (move in listOf("protect", "detect")) {
            val state = duel(
                plain(SQUIRTLE, move, "growth"),
                plain(RATTATA, "tackle", "thunder-wave", "high-jump-kick"),
            )
            for (attack in listOf("tackle", "thunder-wave")) {
                val result = state.play(move, attack)
                assertEquals(
                    listOf(MessageKey.SHIELD_UP, MessageKey.SHIELDED),
                    result.all<Message>().filter { it.side == ME }.map { it.key },
                )
                assertTrue(result.all<Damage>().isEmpty())
                assertNull(result.state.player.current.status)
                // Being stopped is not failing
                assertFalse(result.state.rival.current.lastFailed)
            }
            // Only that turn
            assertTrue(state.play(move, "tackle").state.play("growth", "tackle").damageTo(ME) > 0)
            val crashed = state.play(move, "high-jump-kick").all<Damage>().single()
            assertEquals(DamageSource.CRASH to FOE, crashed.source to crashed.side)
        }
    }

    @Test
    fun `Protect does not stop Roar, nor Feint, which lifts it`() {
        val state = teams(
            listOf(plain(SQUIRTLE, "protect"), plain(GEODUDE, "growth")),
            listOf(plain(RATTATA, "roar", "feint")),
        )
        assertEquals(1, state.play("protect", "roar").state.player.active)
        val feint = state.play("protect", "feint")
        assertTrue(Message(MessageKey.FELL_FOR_FEINT, ME) in feint.events)
        assertTrue(feint.damageTo(ME) > 0)
    }

    @Test
    fun `protecting itself again works one time in three, then in nine, and starts over`() {
        val state = duel(plain(SQUIRTLE, "protect", "endure", "growth"), plain(RATTATA, "growth"))
        assertEquals(1, state.play("protect").state.player.current.guardStreak)
        for ((streak, odds) in listOf(1 to 3, 2 to 9, 3 to 27)) {
            val again = state.withPlayer { it.copy(guardStreak = streak) }
            val asked = mutableListOf<Int>()
            val random = object : Random() {
                override fun nextBits(bitCount: Int) = 0
                override fun nextInt(until: Int): Int = 0.also { asked += until }
            }
            // Endure counts along with Protect
            for (move in listOf("protect", "endure")) {
                asked.clear()
                assertEquals(streak + 1, again.play(move, random = random).state.player.current.guardStreak)
                assertTrue(odds in asked)
                val failed = again.play(move)
                assertTrue(failed.failed(ME))
                assertEquals(0, failed.state.player.current.guardStreak)
            }
            assertEquals(0, again.play("growth").state.player.current.guardStreak)
        }
    }

    @Test
    fun `no guard works for the last one to act`() {
        for (move in GUARD_MOVES.keys) {
            val state = duel(plain(SQUIRTLE, move), plain(RATTATA, "growth"))
            val turn = BattleTurn(state, Unlucky())
            turn.done += FOE
            turn.useMove(ME, move)
            assertTrue(Message(MessageKey.FAILED, ME) in turn.events, move)
            assertTrue(turn.guards.isEmpty())
        }
        // Whoever changes acts first
        val state = teams(listOf(plain(SQUIRTLE, "protect")), List(2) { plain(RATTATA, "growth") })
        val result = BattleEngine.playTurn(state, Action.UseMove("protect"), Action.Switch(1), Unlucky())
        assertTrue(result.failed(ME))
    }

    @Test
    fun `Endure leaves 1 HP however many hits there are, and tells it once`() {
        val state = duel(plain(SQUIRTLE, "endure"), plain(RATTATA, "double-kick", "seismic-toss"))
            .withPlayer { it.copy(hp = 5) }
        for (attack in listOf("double-kick", "seismic-toss")) {
            val result = state.play("endure", attack)
            assertEquals(1, result.state.player.current.hp)
            assertEquals(4, result.damageTo(ME))
            assertEquals(1, result.events.count { it == Message(MessageKey.ENDURED, ME) })
        }
        // It does nothing against poison
        val poisoned = state.withPlayer { it.copy(hp = 1, status = Status.POISON) }.play("endure", "double-kick")
        assertTrue(poisoned.state.player.current.fainted)
    }

    @Test
    fun `Quick Guard stops the moves with priority and Wide Guard those that reach several`() {
        val state = duel(
            plain(SQUIRTLE, "quick-guard", "wide-guard"),
            plain(RATTATA, "quick-attack", "swift", "tackle"),
        )
        val stopped = mapOf(
            ("quick-guard" to "quick-attack") to MessageKey.QUICK_GUARD_HELD,
            ("quick-guard" to "swift") to null,
            ("quick-guard" to "tackle") to null,
            ("wide-guard" to "swift") to MessageKey.WIDE_GUARD_HELD,
            ("wide-guard" to "quick-attack") to null,
            ("wide-guard" to "tackle") to null,
        )
        for ((moves, message) in stopped) {
            val result = state.play(moves.first, moves.second)
            assertEquals(message == null, result.damageTo(ME) > 0, "$moves")
            if (message != null) assertTrue(Message(message, ME) in result.events)
        }
        // They never falter, although they make Protect harder
        val again = state.withPlayer { it.copy(guardStreak = 3) }.play("quick-guard", "quick-attack")
        assertFalse(again.failed(ME))
        assertEquals(4, again.state.player.current.guardStreak)
    }

    // Switches

    @Test
    fun `Roar and Whirlwind send out another one, which steps on the hazards`() {
        for (move in BattleConfig.DRIVING_OUT) {
            val state = teams(listOf(plain(SQUIRTLE, move)), listOf(plain(RATTATA, "growth"), plain(GEODUDE, "growth")))
                .withHazard(FOE, Hazard.SPIKES)
            val result = state.play(move)
            assertEquals(1, result.state.rival.active)
            val after = result.events.dropWhile { it !is Switched }
            assertEquals(Switched(FOE, 0, 1), after[0])
            assertEquals(Message(MessageKey.DRAGGED_OUT, FOE), after[1])
            assertEquals(DamageSource.SPIKES, (after[2] as Damage).source)
        }
    }

    @Test
    fun `Roar goes last, and fails with nobody to send out or against Soundproof`() {
        val alone = duel(plain(RATTATA, "roar"), plain(SQUIRTLE, "growth")).play("roar")
        assertTrue(alone.failed(ME))
        assertEquals(FOE, alone.all<MoveUsed>().first().side)

        val deaf = teams(
            listOf(plain(SQUIRTLE, "roar", "whirlwind")),
            List(2) { with("soundproof", RATTATA, "growth") },
        )
        assertEquals(0, deaf.play("roar").state.rival.active)
        assertEquals(1, deaf.play("whirlwind").state.rival.active)
    }

    @Test
    fun `against a wild Pokémon Roar ends the battle, unless it has a higher level`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        val result = teams(listOf(plain(SQUIRTLE, "roar")), listOf(plain(RATTATA, "growth")), wild).play("roar")
        assertEquals(Outcome.FLED, result.state.outcome)
        assertTrue(Message(MessageKey.DRIVEN_AWAY, FOE) in result.events)
        val higher = teams(listOf(plain(SQUIRTLE, "roar")), listOf(pokemon(RATTATA, 51, "growth")), wild).play("roar")
        assertTrue(higher.failed(ME))
        assertNull(higher.state.outcome)
    }

    private fun passer(moves: Array<String> = arrayOf("baton-pass", "growth")) = teams(
        listOf(plain(RATTATA, *moves), plain(GEODUDE, "growth"), plain(EKANS, "growth")),
        listOf(plain(SQUIRTLE, "tackle", "growth")),
    ).withPlayer {
        it.copy(
            stages = mapOf(Stat.ATTACK to 2, Stat.SPEED to 1),
            confusion = 0,
            infatuated = true,
            guardStreak = 2,
        )
    }

    @Test
    fun `Baton Pass waits for who comes out, which gets the stats and what was left of the turn`() {
        val stopped = passer().play("baton-pass", "tackle", Unlucky())
        assertEquals(Phase.REPLACING, stopped.state.phase)
        assertEquals(mapOf(FOE to Action.UseMove("tackle")), stopped.state.pending)
        assertTrue(stopped.all<Damage>().isEmpty())

        // As it is kept between requests
        val saved = Json.decodeFromString<BattleState>(Json.encodeToString(stopped.state))
        val result = BattleEngine.replace(saved, 1, Unlucky())
        assertEquals(Switched(ME, 0, 1, mapOf(Stat.ATTACK to 2, Stat.SPEED to 1)), result.all<Switched>().single())
        assertEquals(mapOf(Stat.ATTACK to 2, Stat.SPEED to 1), result.state.player.current.stages)
        assertFalse(result.state.player.current.infatuated)
        assertEquals(0, result.state.player.current.guardStreak)
        assertTrue(result.state.player.members[0].stages.isEmpty())
        assertTrue(result.damageTo(ME) > 0)
        assertEquals(Phase.CHOOSING, result.state.phase)
        assertTrue(result.state.pending.isEmpty() && result.state.passing.isEmpty())
    }

    @Test
    fun `Baton Pass also passes confusion, and nothing goes to the next one that comes out`() {
        val state = passer().withPlayer { it.copy(confusion = 4) }.play("baton-pass", "growth", Unlucky()).state
        val result = BattleEngine.replace(state, 1, Unlucky())
        assertEquals(3, result.state.player.current.confusion)
        assertTrue(result.all<Switched>().single().confused)
        val next = BattleEngine.playTurn(result.state, Action.Switch(2), Action.UseMove("growth"), Unlucky())
        assertEquals(Switched(ME, 1, 2), next.all<Switched>().single())
        assertTrue(next.state.player.current.stages.isEmpty())
    }

    @Test
    fun `used last, Baton Pass leaves only the end of the turn`() {
        val slow = teams(
            listOf(plain(SQUIRTLE, "baton-pass"), plain(GEODUDE, "growth")),
            listOf(plain(RATTATA, "tackle")),
        ).copy(weather = WeatherState(Weather.RAIN, 3))
        val stopped = slow.play("baton-pass", "tackle")
        assertTrue(stopped.damageTo(ME) > 0)
        assertTrue(stopped.state.pending.isEmpty())
        assertEquals(3, stopped.state.weather?.turns)
        val result = BattleEngine.replace(stopped.state, 1, Unlucky())
        assertTrue(result.all<Damage>().isEmpty())
        assertEquals(2, result.state.weather?.turns)
    }

    @Test
    fun `Baton Pass fails with nobody to pass to, and the rival does it at once`() {
        assertTrue(duel(plain(SQUIRTLE, "baton-pass")).play("baton-pass").failed(ME))

        val state = teams(
            listOf(plain(SQUIRTLE, "tackle")),
            listOf(plain(RATTATA, "baton-pass"), plain(GEODUDE, "growth")),
        ).withRival { it.copy(stages = mapOf(Stat.DEFENSE to 3)) }
        val result = state.play("tackle", "baton-pass")
        assertEquals(1, result.state.rival.active)
        assertEquals(3, result.state.rival.current.stage(Stat.DEFENSE))
        // The one that has come out takes the hit
        assertTrue(result.state.rival.current.hp < result.state.rival.current.stats.hp)
        assertEquals(result.state.rival.members[0].stats.hp, result.state.rival.members[0].hp)
    }

    @Test
    fun `who takes the baton may faint of the hazards, and the turn goes on`() {
        val state = passer().withHazard(ME, Hazard.SPIKES).weaken(ME, 1).play("baton-pass", "tackle", Unlucky()).state
        val result = BattleEngine.replace(state, 1, Unlucky())
        assertEquals(listOf(Fainted(ME)), result.all<Fainted>())
        assertTrue(result.failed(FOE))
        assertEquals(Phase.REPLACING, result.state.phase)
        val last = BattleEngine.replace(result.state, 2, Unlucky())
        assertEquals(Phase.CHOOSING, last.state.phase)
        assertTrue(last.state.player.current.stages.isEmpty())
    }

    // Between two people

    @Test
    fun `in a versus battle only who passes the baton chooses, and is not told what the other is about to do`() {
        val start = BattleEngine.start(
            listOf(plain(RATTATA, "baton-pass"), plain(GEODUDE, "growth")),
            listOf(plain(SQUIRTLE, "tackle"), plain(EKANS, "growth")),
            versusRules(false),
            Unlucky(),
        ).state
        val actions = mapOf(ME to Action.UseMove("baton-pass"), FOE to Action.UseMove("tackle"))
        val stopped = BattleEngine.playVersus(start, actions, Unlucky())
        assertEquals(setOf(ME), stopped.state.awaiting)
        for (side in SideId.entries) {
            val told = Json.encodeToString(stopped.state.viewFor(side)) + stopped.events.viewFor(side)
            assertFalse("pending" in told, told)
            assertEquals(side == ME, stopped.state.viewFor(side).player.passing)
        }
        val told = Json.encodeToString(stopped.events.viewFor(ME)) + Json.encodeToString(stopped.state.viewFor(ME))
        assertFalse("tackle" in told, told)

        val result = BattleEngine.playVersus(stopped.state, mapOf(ME to Action.Switch(1)), Unlucky())
        assertTrue(result.damageTo(ME) > 0)
        assertEquals(Phase.CHOOSING, result.state.phase)
    }

    @Test
    fun `both may pass the baton in the same turn`() {
        val start = BattleEngine.start(
            listOf(plain(RATTATA, "baton-pass"), plain(GEODUDE, "growth")),
            listOf(plain(SQUIRTLE, "baton-pass"), plain(EKANS, "growth")),
            versusRules(false),
            Unlucky(),
        ).state
        val pass = Action.UseMove("baton-pass")
        val first = BattleEngine.playVersus(start, mapOf(ME to pass, FOE to pass), Unlucky()).state
        assertEquals(setOf(ME), first.awaiting)
        val second = BattleEngine.playVersus(first, mapOf(ME to Action.Switch(1)), Unlucky()).state
        assertEquals(setOf(FOE), second.awaiting)
        val last = BattleEngine.playVersus(second, mapOf(FOE to Action.Switch(1)), Unlucky()).state
        assertEquals(listOf(1, 1), listOf(last.player.active, last.rival.active))
        assertEquals(setOf(ME, FOE), last.awaiting)
    }

    @Test
    fun `each one sees the hazards and the barriers from their side`() {
        val state = teams(listOf(plain(SQUIRTLE, "growth")), listOf(plain(RATTATA, "growth")), versusRules(false))
            .withHazard(ME, Hazard.SPIKES, 2)
            .withBarrier(FOE, Barrier.REFLECT)
        assertEquals(mapOf(Hazard.SPIKES to 2), state.viewFor(ME).player.hazards)
        assertFalse(state.viewFor(ME).player.passing)
        assertEquals(mapOf(Hazard.SPIKES to 2), state.viewFor(FOE).rival.hazards)
        assertTrue(state.viewFor(FOE).player.hazards.isEmpty())
        assertEquals(mapOf(Barrier.REFLECT to 5), state.viewFor(ME).rival.barriers)
        assertEquals(mapOf(Barrier.REFLECT to 5), state.viewFor(FOE).player.barriers)
        assertTrue(state.viewFor(ME).player.barriers.isEmpty())
        assertEquals(
            BarrierChanged(FOE, Barrier.REFLECT, BarrierPhase.END),
            BarrierChanged(ME, Barrier.REFLECT, BarrierPhase.END).mirrored(),
        )
        assertEquals(state, state.mirrored().mirrored())
    }

    @Test
    fun `both that come out at once step on their hazards`() {
        val state = teams(
            List(2) { plain(GEODUDE, "growth") },
            List(2) { plain(GEODUDE, "growth") },
            versusRules(false),
        ).withHazard(ME, Hazard.SPIKES).withHazard(FOE, Hazard.STEALTH_ROCK)
            .withPlayer { it.copy(hp = 0) }
            .withRival { it.copy(hp = 0) }
            .copy(phase = Phase.REPLACING, replacing = SideId.entries.toSet())
        val result = BattleEngine.playVersus(state, SideId.entries.associateWith { Action.Switch(1) }, Unlucky())
        assertEquals(
            setOf(ME to DamageSource.SPIKES, FOE to DamageSource.STEALTH_ROCK),
            result.all<Damage>().map { it.side to it.source }.toSet(),
        )
        val fainting = BattleEngine.playVersus(
            state.weaken(ME, 1),
            SideId.entries.associateWith { Action.Switch(1) },
            Unlucky(),
        )
        assertEquals(Outcome.LOST, fainting.state.outcome)
    }

    // Saved battles

    @Test
    fun `a battle saved before there were sides goes on`() {
        val state = duel(plain(SQUIRTLE, *moves))
        val saved = Json.encodeToString(state)
        for (field in listOf("sides", "rooms", "passing", "pending", "guardStreak")) assertFalse(field in saved)
        assertEquals(state, Json.decodeFromString(saved))
        val going = state.play("spikes").state.play("reflect").state.play("gravity").state
        assertEquals(going, Json.decodeFromString(Json.encodeToString(going)))
    }

    // The rival

    private fun rival(vararg moves: String, difficulty: Difficulty = Difficulty.HARD, bench: Int = 1) = teams(
        List(1 + bench) { plain(GEODUDE, "tackle", "growth") },
        List(2) { plain(CHARIZARD, *moves) },
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    private fun BattleState.picks(random: Random = Lucky()) = (BattleAi.action(this, random) as Action.UseMove).move

    @Test
    fun `no rival repeats what is already there nor protects itself again and again`() {
        for (difficulty in Difficulty.entries) {
            fun state(move: String, bench: Int = 1) = rival(move, "scratch", difficulty = difficulty, bench = bench)
            val done = listOf(
                state("reflect").withBarrier(FOE, Barrier.REFLECT),
                state("stealth-rock").withHazard(ME, Hazard.STEALTH_ROCK),
                state("spikes").withHazard(ME, Hazard.SPIKES, 3),
                state("spikes", bench = 0),
                state("gravity").copy(rooms = mapOf(Room.GRAVITY to 3)),
                state("wonder-room").copy(rooms = mapOf(Room.WONDER_ROOM to 3)),
                state("protect").withRival { it.copy(guardStreak = 1) },
                state("roar", bench = 0),
                state("haze"),
                state("quick-guard"),
                state("wide-guard"),
            )
            for (state in done) repeat(20) { assertEquals("scratch", state.picks(Random(it))) }
        }
    }

    @Test
    fun `a rival that thinks uses them when they are worth it`() {
        assertEquals("reflect", rival("scratch", "reflect", "light-screen").picks())
        assertEquals("stealth-rock", rival("scratch", "stealth-rock").picks())
        assertEquals("spikes", rival("scratch", "spikes").withHazard(ME, Hazard.SPIKES, 2).picks())
        assertEquals("scratch", rival("scratch", "protect").picks())
        val poisoned = rival("scratch", "protect").withPlayer { it.copy(status = Status.BAD_POISON) }
        assertEquals("protect", poisoned.picks())
        val raised = rival("scratch", "roar", "haze").withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 2)) }
        assertEquals("roar", raised.picks())
        assertEquals("scratch", rival("scratch", "roar").picks())
        val strong = rival("scratch", "baton-pass").withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) }
        assertEquals("baton-pass", strong.picks())
        assertEquals("safeguard", rival("scratch", "safeguard").picks())
        assertEquals("scratch", rival("scratch", "mist", "tailwind", "gravity", "endure").picks())
    }

    @Test
    fun `a rival counts on Gravity and on the barriers`() {
        val state = teams(
            listOf(plain(CHARIZARD, "growth")),
            listOf(plain(GEODUDE, "earthquake", "tackle")),
            BattleRules(OpponentKind.TRAINER, Difficulty.HARD),
        )
        assertEquals("tackle", state.picks(Unlucky()))
        val heavy = state.withPlayer { it.copy(volatiles = setOf(Volatile.HEAVY)) }
        assertEquals("earthquake", heavy.picks(Unlucky()))
    }

    @Test
    fun `whole battles with all these moves always end`() {
        val pool = (BARRIER_MOVES.keys + HAZARD_MOVES.keys + ROOM_MOVES.keys + GUARD_MOVES.keys).toList() +
            listOf("haze", "baton-pass", "roar", "whirlwind", "brick-break", "rapid-spin", "earthquake", "tackle")
        val species = listOf(RATTATA, GEODUDE, CHARIZARD, EKANS, SQUIRTLE, GASTLY)
        repeat(150) { seed ->
            val random = Random(seed)
            fun team() = List(4) {
                plain(species.random(random), *pool.shuffled(random).take(3).toTypedArray(), "tackle")
            }
            var state = BattleEngine.start(team(), team(), versusRules(false), random).state
            var steps = 0
            while (state.phase != Phase.ENDED && steps++ < 2000) {
                val actions = state.awaiting.associateWith { state.randomAction(it, random) }
                state = BattleEngine.playVersus(state, actions, random).state
                if (state.phase == Phase.CHOOSING) assertTrue(state.pending.isEmpty() && state.passing.isEmpty())
            }
            assertEquals(Phase.ENDED, state.phase, "seed $seed")

            var story = teams(team(), team(), BattleRules(OpponentKind.TRAINER, Difficulty.VERY_HARD))
            steps = 0
            while (story.phase != Phase.ENDED && steps++ < 2000) {
                story = if (story.phase == Phase.REPLACING) {
                    BattleEngine.replace(story, story.player.bench.random(random), random).state
                } else {
                    val own = story.usableMoves(SideId.PLAYER).randomOrNull(random)?.id ?: BattleConfig.STRUGGLE
                    BattleEngine.playTurn(story, Action.UseMove(own), BattleAi.action(story, random), random).state
                }
            }
            assertEquals(Phase.ENDED, story.phase, "seed $seed")
        }
    }
}
