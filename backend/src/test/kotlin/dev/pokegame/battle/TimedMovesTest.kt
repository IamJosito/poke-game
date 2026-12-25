package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val HP = 2000
private const val GENGAR = 94
private const val DITTO = 132

/** The moves that depend on when they are used and on what the one in front is about to do, or has done */
class TimedMovesTest : DuelTest() {
    /** Charizard, which is faster, against a Snorlax, both with plenty of HP */
    private fun arena(move: String, reply: String = "splash", user: Int = charizard, target: Int = SNORLAX): BattleState =
        duel(plain(user, move, "splash", "tackle"), plain(target, reply, "splash", "tackle")).lasting()

    private fun BattleState.lasting(): BattleState {
        fun Combatant.tough() = copy(stats = stats.copy(hp = HP), hp = HP)
        return withPlayer { it.tough() }.withRival { it.tough() }
    }

    /** The player goes after the rival */
    private fun BattleState.late() = withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }

    private fun BattleState.reloaded(): BattleState = Json.decodeFromString(Json.encodeToString(this))

    private fun TurnResult.hits(side: SideId = foe) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.map { it.amount }

    private fun BattleState.dealt(move: String, power: Int) =
        Pokedex.move(move).let { damage(player.current, rival.current, power, it.type, it.damageClass == "physical", move = move) }

    // Bide

    @Test
    fun `Bide takes the hits of two turns and gives back twice as much`() {
        val turn = arena("bide", "tackle").play("bide", "tackle")
        // The rival goes on hitting until the end, but only what comes before the last turn of Bide counts
        assertEquals(listOf(MessageKey.BIDING, MessageKey.BIDING), turn.told(me))
        assertEquals(1, turn.all<MoveUsed>().count { it.move == "bide" })
        val taken = turn.hits(me)
        assertEquals(3, taken.size)
        // It goes first, with its priority, so the third hit comes after
        assertEquals(listOf(2 * (taken[0] + taken[1])), turn.hits(foe))
        assertNull(turn.mine.lock)
        assertEquals(0, turn.mine.bide)
        assertEquals(Pokedex.move("bide").pp - 1, turn.mine.moves.first().pp)
    }

    @Test
    fun `Bide fails with nothing to give back, does nothing to a Ghost and is over if its user cannot move`() {
        val calm = duel(plain(charizard, "bide"), plain(SNORLAX, "splash")).play("bide")
        assertTrue(calm.failed())
        assertEquals(emptyList(), calm.hits())

        val ghost = arena("bide", "tackle", target = GENGAR).play("bide", "tackle")
        assertTrue(MessageKey.NO_EFFECT in ghost.told(foe))
        assertEquals(emptyList(), ghost.hits())

        // Asleep in the middle of it, nothing is kept
        val busy = arena("bide").withPlayer { it.copy(lock = Lock(LockKind.BIDE, BIDE, 1), bide = 80, status = Status.SLEEP, statusTurns = 3) }
        val asleep = busy.play("bide", random = Unlucky())
        assertNull(asleep.mine.lock)
        assertEquals(0, asleep.mine.bide)
        assertEquals(emptyList(), asleep.hits())
    }

    @Test
    fun `what Bide keeps is still there after loading the battle again`() {
        val busy = arena("bide").withPlayer { it.copy(lock = Lock(LockKind.BIDE, BIDE, 0), bide = 80) }.reloaded()
        assertEquals(listOf(160), busy.play("bide").hits())
        // Leaving forgets it
        assertEquals(0, busy.player.current.recalled().bide)
    }

    // Beak Blast and Shell Trap

    @Test
    fun `Beak Blast burns who touches its user before it moves, and nobody else`() {
        val touched = arena("beak-blast", "tackle").play("beak-blast", "tackle")
        assertEquals(MessageKey.HEATING_BEAK, touched.told(me).first())
        // It is told before anybody moves, and it goes last
        assertTrue(touched.events.indexOf(Message(MessageKey.HEATING_BEAK, me)) < touched.events.indexOfFirst { it is MoveUsed })
        assertEquals(listOf(foe to Status.BURN), touched.all<StatusApplied>().map { it.side to it.status })
        assertEquals(1, touched.hits().size)
        assertTrue(touched.mine.volatiles.none { it.readying })

        assertEquals(emptyList(), arena("beak-blast", "swift").play("beak-blast", "swift").all<StatusApplied>())
        // Dragon Tail goes after it, when the beak is no longer hot
        assertEquals(emptyList(), arena("beak-blast", "dragon-tail").play("beak-blast", "dragon-tail").all<StatusApplied>())
        val padded = arena("beak-blast", "tackle").withRival { it.copy(heldItem = "protective-pads") }
        assertEquals(emptyList(), padded.play("beak-blast", "tackle").all<StatusApplied>())
    }

    @Test
    fun `Shell Trap only goes off after a physical hit`() {
        val sprung = arena("shell-trap", "tackle").play("shell-trap", "tackle")
        assertEquals(MessageKey.SETTING_TRAP, sprung.told(me).first())
        assertEquals(1, sprung.hits().size)
        assertTrue(sprung.mine.volatiles.none { it.readying })
        for (reply in listOf("swift", "splash", "dragon-tail")) {
            val unsprung = arena("shell-trap", reply).play("shell-trap", reply)
            assertEquals(emptyList(), unsprung.hits(), reply)
            assertTrue(MessageKey.TRAP_UNSPRUNG in unsprung.told(me), reply)
            assertFalse(unsprung.failed(), reply)
        }
        // It would hit everybody in front
        assertTrue(Pokedex.move("shell-trap").spread)
    }

    // Twice in a row

    @Test
    fun `Blood Moon and Gigaton Hammer cannot be chosen twice in a row`() {
        for (move in NOT_TWICE) {
            val state = arena(move)
            assertNull(state.blockOf(me, move))
            val once = state.play(move).state.reloaded()
            assertEquals(Block(BlockReason.RECENT), once.blockOf(me, move))
            assertFalse(once.usableMoves(me).any { it.id == move })
            assertNull(once.play("splash").state.blockOf(me, move))
            // With nothing else it struggles, and then it can again
            val alone = duel(plain(charizard, move), plain(SNORLAX, "splash")).lasting().play(move).state
            val struggle = BattleEngine.playTurn(alone, Action.UseMove(BattleConfig.STRUGGLE), Action.UseMove("splash"), Unlucky())
            assertEquals(BattleConfig.STRUGGLE, struggle.all<MoveUsed>().first().move)
            assertNull(struggle.state.blockOf(me, move))
        }
    }

    @Test
    fun `Encore makes Gigaton Hammer be used again in the turn it is used`() {
        val state = arena("gigaton-hammer", "encore").late().withPlayer { it.copy(lastMove = "gigaton-hammer") }
        val turn = state.play("splash", "encore")
        assertEquals("gigaton-hammer", turn.all<MoveUsed>().last().move)
    }

    // Giving back

    @Test
    fun `Metal Burst and Comeuppance give back half as much again of the last hit, of any class`() {
        for (move in RETURNING) {
            for (reply in listOf("tackle", "swift")) {
                val turn = arena(move, reply).late().play(move, reply)
                assertEquals(listOf(turn.hits(me).single() * 3 / 2), turn.hits(), "$move after $reply")
            }
            // Nothing has hit it yet, or nothing will
            assertTrue(arena(move, "tackle").play(move, "tackle").failed(), move)
            assertTrue(arena(move).late().play(move).failed(), move)
        }
    }

    // Doom Desire

    @Test
    fun `Doom Desire strikes two turns later as a move of Steel, and shares its place with Future Sight`() {
        val state = duel(plain(charizard, "doom-desire", "future-sight", "splash"), plain(SNORLAX, "splash")).lasting()
        val first = state.play("doom-desire")
        assertTrue(MessageKey.DOOM_DESIRE_USED in first.told(me))
        assertTrue(first.state.play("doom-desire").failed())
        assertTrue(first.state.play("future-sight").failed())
        val second = first.state.reloaded().play("splash")
        assertEquals(emptyList(), second.hits())
        val third = second.state.play("splash")
        assertTrue(MessageKey.DOOM_DESIRE_HIT in third.told(foe))
        assertEquals(listOf(state.dealt("doom-desire", 140)), third.hits())
        assertEquals(emptyMap(), third.state.futures)
        assertTrue(state.play("future-sight").state.play("doom-desire").failed())
    }

    // The first turn, and what the other one is about to do

    @Test
    fun `First Impression only works the first turn its user is out`() {
        val first = arena("first-impression", "quick-attack").play("first-impression", "quick-attack")
        assertEquals("first-impression", first.all<MoveUsed>().first().move)
        assertEquals(1, first.hits().size)
        assertTrue(first.state.play("first-impression").failed())
    }

    @Test
    fun `Thunderclap needs an attack on its way`() {
        assertEquals(1, arena("thunderclap", "tackle").play("thunderclap", "tackle").hits().size)
        assertTrue(arena("thunderclap").play("thunderclap").failed())
        assertTrue(arena("thunderclap", "extreme-speed").play("thunderclap", "extreme-speed").failed())
        val resting = arena("thunderclap", "hyper-beam").withRival { it.copy(lock = Lock(LockKind.RECHARGE, "hyper-beam")) }
        assertTrue(resting.play("thunderclap", "hyper-beam").failed())
        // Me First counts as an attack
        assertEquals(1, arena("thunderclap", "me-first").play("thunderclap", "me-first").hits().size)
    }

    @Test
    fun `Upper Hand only stops the attacks that would go first, and makes them flinch`() {
        val turn = arena("upper-hand", "quick-attack").play("upper-hand", "quick-attack")
        assertEquals(1, turn.hits().size)
        assertTrue(MessageKey.FLINCHED in turn.told(foe))
        for (reply in listOf("tackle", "protect", "splash")) {
            assertTrue(arena("upper-hand", reply).play("upper-hand", reply).failed(), reply)
        }
        // Grassy Glide is one of them on its terrain
        val glide = arena("upper-hand", "grassy-glide")
        assertTrue(glide.play("upper-hand", "grassy-glide").failed())
        val meadow = glide.copy(terrain = TerrainState(Terrain.GRASSY, 5)).play("upper-hand", "grassy-glide")
        assertTrue(MessageKey.FLINCHED in meadow.told(foe))
    }

    @Test
    fun `Grassy Glide goes first on Grassy Terrain if its user is on the ground`() {
        val state = duel(plain(SNORLAX, "grassy-glide"), plain(charizard, "splash")).lasting()
        fun first(state: BattleState) = state.play("grassy-glide").all<MoveUsed>().first().side
        assertEquals(foe, first(state))
        val meadow = state.copy(terrain = TerrainState(Terrain.GRASSY, 5))
        assertEquals(me, first(meadow))
        assertEquals(foe, first(state.copy(terrain = TerrainState(Terrain.ELECTRIC, 5))))
        assertEquals(foe, first(meadow.withPlayer { it.copy(levitating = 3) }))
    }

    // Me First

    @Test
    fun `Me First gets ahead of the attack of the other one, half as strong again`() {
        val state = arena("me-first", "body-slam")
        val turn = state.play("me-first", "body-slam")
        assertEquals(listOf("me-first" to false, "body-slam" to true, "body-slam" to false), turn.all<MoveUsed>().map { it.move to it.called })
        assertEquals(state.dealt("body-slam", 85 * 3 / 2), turn.hits().single())
        assertTrue(turn.mine.volatiles.none { it.passing })
        assertEquals(Pokedex.move("me-first").pp - 1, turn.mine.moves.first().pp)
    }

    @Test
    fun `Me First fails if it is late, or against a status move or those it cannot use`() {
        assertTrue(arena("me-first", "body-slam").late().play("me-first", "body-slam").failed())
        for (reply in listOf("growl", "focus-punch", "thief", "metal-burst", "beak-blast")) {
            assertTrue(arena("me-first", reply).play("me-first", reply).failed(), reply)
        }
        val switching = teams(listOf(plain(charizard, "me-first")), listOf(plain(SNORLAX, "tackle"), plain(GEODUDE, "tackle")))
        assertTrue(BattleEngine.playTurn(switching, Action.UseMove("me-first"), Action.Switch(1), Unlucky()).failed())
    }

    @Test
    fun `an Assault Vest lets Me First be chosen, and nothing repeats nor copies it`() {
        assertNull(arena("me-first").withPlayer { it.copy(heldItem = ASSAULT_VEST) }.blockOf(me, "me-first"))
        assertFalse("me-first" in METRONOME_MOVES)
        val encore = duel(plain(charizard, "encore"), plain(SNORLAX, "me-first")).withRival { it.copy(lastMove = "me-first") }
        assertTrue(encore.play("encore", "me-first").failed())
        val copycat = duel(plain(charizard, "copycat"), plain(SNORLAX, "splash")).copy(lastMove = "me-first")
        assertTrue(copycat.play("copycat").failed())
        val mimic = duel(plain(charizard, "mimic"), plain(SNORLAX, "splash")).withRival { it.copy(lastMove = "me-first") }
        assertTrue(mimic.play("mimic").failed())
    }

    @Test
    fun `nobody uses in its sleep those that need to be awake`() {
        for (move in listOf("bide", "beak-blast", "shell-trap", "me-first")) {
            val asleep = duel(plain(charizard, "sleep-talk", move), plain(SNORLAX, "tackle"))
                .withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }
            assertTrue(asleep.play("sleep-talk", "tackle").failed(), move)
        }
        for (move in listOf("beak-blast", "shell-trap")) {
            assertTrue(duel(plain(charizard, "copycat")).copy(lastMove = move).play("copycat").failed(), move)
        }
    }

    // Present

    /** Among 10 it draws [value], and is unlucky in the rest */
    private class Gift(private val value: Int) : Random() {
        override fun nextBits(bitCount: Int) = 0
        override fun nextInt(until: Int) = if (until == 10) value else if (until == 100) 0 else until - 1
    }

    @Test
    fun `Present hits with 40, 80 or 120, or heals a quarter of the HP`() {
        val state = arena("present")
        val powers = mapOf(2 to 40, 5 to 40, 6 to 80, 8 to 80, 9 to 120)
        for ((roll, power) in powers) {
            assertEquals(state.dealt("present", power), state.play("present", random = Gift(roll)).hits().single(), "$roll")
        }
        for (roll in 0..1) {
            val healed = state.withRival { it.copy(hp = 100) }.play("present", random = Gift(roll))
            assertEquals(listOf(HP / 4), healed.all<Heal>().filter { it.side == foe }.map { it.amount })
            assertEquals(emptyList(), healed.hits())
        }
        // With all its HP it does nothing, and to a Ghost neither
        assertTrue(MessageKey.NO_EFFECT in state.play("present", random = Gift(0)).told(foe))
        val ghost = arena("present", target = GENGAR).withRival { it.copy(hp = 100) }.play("present", random = Gift(0))
        assertEquals(emptyList(), ghost.all<Heal>())
        assertTrue(MessageKey.NO_EFFECT in ghost.told(foe))
        assertEquals(52, USUAL_PRESENT)
    }

    // Pursuit

    private fun fleeing(vararg moves: String, hp: Int = HP): BattleState = teams(
        listOf(plain(SNORLAX, *moves)),
        listOf(plain(charizard, "splash"), plain(RATTATA, "splash")),
    ).lasting().withRival { it.copy(hp = hp) }

    private fun BattleState.leave(move: String, random: Random = Unlucky()) =
        BattleEngine.playTurn(this, Action.UseMove(move), Action.Switch(1), random)

    @Test
    fun `Pursuit hits twice as hard who is leaving, before it does, and never misses it`() {
        val state = fleeing("pursuit")
        val turn = state.withRival { it.copy(stages = mapOf(Stat.EVASION to 6)) }.leave("pursuit")
        assertEquals(state.dealt("pursuit", 80), turn.hits().single())
        assertEquals(emptyList(), turn.all<Missed>())
        val order = turn.events.filter { it is Damage || (it is Switched) }
        assertEquals(listOf(true, false), order.map { it is Damage })
        assertEquals(1, turn.all<MoveUsed>().size)
        assertEquals(1, turn.state.rival.active)
        assertEquals(state.dealt("pursuit", 40), state.play("pursuit").hits().single())
    }

    @Test
    fun `who falls to a Pursuit does not get to leave, and another one takes its place at the end`() {
        val turn = fleeing("pursuit", hp = 1).leave("pursuit")
        assertEquals(listOf(foe), turn.all<Fainted>().map { it.side })
        assertEquals(1, turn.all<Switched>().size)
        assertTrue(turn.events.indexOfFirst { it is Fainted } < turn.events.indexOfFirst { it is Switched })

        // The player has to choose again
        val mine = teams(listOf(plain(charizard, "splash"), plain(RATTATA, "splash")), listOf(plain(SNORLAX, "pursuit"))).withPlayer { it.copy(hp = 1) }
        val caught = BattleEngine.playTurn(mine, Action.Switch(1), Action.UseMove("pursuit"), Unlucky())
        assertEquals(Phase.REPLACING, caught.state.phase)
        assertEquals(emptyList(), caught.all<Switched>())
        val out = BattleEngine.replace(caught.state.reloaded(), 1)
        assertEquals(1, out.state.player.active)
        assertEquals(Phase.CHOOSING, out.state.phase)
    }

    @Test
    fun `Pursuit does not get to who leaves when its user cannot move`() {
        val asleep = fleeing("pursuit").withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }.leave("pursuit")
        assertEquals(emptyList(), asleep.hits())
        assertEquals(1, asleep.state.rival.active)
        // Any other move waits for the one coming in
        val other = fleeing("tackle").leave("tackle")
        assertTrue(other.events.indexOfFirst { it is Switched } < other.events.indexOfFirst { it is Damage })
    }

    @Test
    fun `an Eject Button takes who a Pursuit hits out, instead of its switch`() {
        val state = teams(
            listOf(plain(charizard, "splash"), plain(RATTATA, "splash"), plain(PIKACHU, "splash")),
            listOf(plain(SNORLAX, "pursuit")),
        ).lasting().withPlayer { it.copy(heldItem = "eject-button") }
        val turn = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("pursuit"), Unlucky())
        assertEquals(Phase.REPLACING, turn.state.phase)
        val out = BattleEngine.replace(turn.state.reloaded(), 2, Unlucky())
        assertEquals(2, out.state.player.active)
        // The rival has already moved
        assertEquals(emptyList(), out.all<MoveUsed>())
        assertEquals(Phase.CHOOSING, out.state.phase)
    }

    @Test
    fun `Pursuit works the same between friends`() {
        val rules = BattleRules(OpponentKind.FRIEND)
        val state = teams(listOf(plain(SNORLAX, "pursuit")), listOf(plain(charizard, "splash"), plain(RATTATA, "splash")), rules).lasting()
        val turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("pursuit"), foe to Action.Switch(1)), Unlucky())
        assertEquals(state.dealt("pursuit", 80), turn.hits().single())
        assertEquals(1, turn.state.rival.active)
    }

    // Synchronoise

    @Test
    fun `Synchronoise only reaches those that share a type with its user`() {
        assertEquals(1, arena("synchronoise", user = SNORLAX, target = RATTATA).play("synchronoise").hits().size)
        val other = arena("synchronoise").play("synchronoise")
        assertEquals(emptyList(), other.hits())
        assertTrue(MessageKey.NO_EFFECT in other.told(foe))
        // A type that has burnt out is not shared
        val spent = arena("synchronoise", target = DITTO).withPlayer { it.copy(typeOverride = listOf(NO_TYPE)) }
            .withRival { it.copy(typeOverride = listOf(NO_TYPE)) }
        assertEquals(emptyList(), spent.play("synchronoise").hits())
    }

    // The rival

    private fun BattleState.chosen(difficulty: Difficulty = Difficulty.HARD, random: Random = Unlucky()) =
        BattleAi.action(copy(rules = rules.copy(difficulty = difficulty)), random)

    private fun rival(vararg moves: String, foes: List<String> = listOf("splash"), id: Int = SNORLAX) =
        duel(plain(charizard, *foes.toTypedArray()), plain(id, *moves)).lasting()

    @Test
    fun `the rival does not choose what cannot work`() {
        val useless = mapOf(
            "bide" to rival("bide", "tackle"),
            "metal-burst" to rival("metal-burst", "tackle"),
            "comeuppance" to rival("comeuppance", "tackle", foes = listOf("tackle")).withRival { it.copy(stats = it.stats.copy(speed = 900)) },
            "shell-trap" to rival("shell-trap", "tackle", foes = listOf("swift")),
            "thunderclap" to rival("thunderclap", "tackle"),
            "upper-hand" to rival("upper-hand", "tackle", foes = listOf("tackle")),
            "me-first" to rival("me-first", "tackle", foes = listOf("tackle")),
            "first-impression" to rival("first-impression", "tackle").withRival { it.copy(acted = true) },
            "steel-roller" to rival("steel-roller", "tackle"),
            "synchronoise" to rival("synchronoise", "tackle"),
            "double-shock" to rival("double-shock", "tackle"),
            "hyperspace-fury" to rival("hyperspace-fury", "tackle"),
            "doom-desire" to rival("doom-desire", "tackle").copy(futures = mapOf(me to FutureSight(2, 0))),
            "blood-moon" to rival("blood-moon", "tackle").withRival { it.copy(lastMove = "blood-moon") },
        )
        for ((move, state) in useless) {
            for (difficulty in listOf(Difficulty.EASY, Difficulty.HARD)) {
                for (random in listOf(Lucky(), Unlucky())) {
                    assertEquals(Action.UseMove("tackle"), state.chosen(difficulty, random), "$move at $difficulty")
                }
            }
        }
    }

    @Test
    fun `the rival gives hits back when it has seen one coming`() {
        for (move in listOf("bide", "metal-burst", "comeuppance", "shell-trap")) {
            val state = rival(move, "tackle", foes = listOf("tackle"))
            assertEquals(Action.UseMove("tackle"), state.chosen(random = Lucky()), move)
            assertEquals(Action.UseMove(move), state.withPlayer { it.copy(lastUsed = "tackle") }.chosen(random = Lucky()), move)
        }
        val special = rival("shell-trap", "tackle", foes = listOf("tackle", "swift")).withPlayer { it.copy(lastUsed = "swift") }
        assertEquals(Action.UseMove("tackle"), special.chosen(random = Lucky()))
    }

    @Test
    fun `the rival uses Upper Hand after a priority move and Me First to get ahead of a good one`() {
        val state = rival("upper-hand", "tackle", foes = listOf("quick-attack", "tackle"))
        assertEquals(Action.UseMove("tackle"), state.chosen())
        // Against a Rock type a Fighting move is worth it
        val hasty = state.withPlayer { it.copy(lastUsed = "quick-attack", typeOverride = listOf("rock")) }
        assertEquals(Action.UseMove("upper-hand"), hasty.chosen())

        val swift = duel(plain(SNORLAX, "low-kick"), plain(charizard, "me-first", "ember")).lasting()
            .withPlayer { it.copy(lastMove = "low-kick") }
        assertEquals(Action.UseMove("me-first"), swift.chosen(random = Lucky()))
        assertEquals(Action.UseMove("ember"), swift.withPlayer { it.copy(lastMove = null) }.chosen(random = Lucky()))
    }

    @Test
    fun `Metronome can start a Bide`() {
        val turn = duel(plain(charizard, "metronome"), plain(SNORLAX, "tackle")).lasting().play("metronome", "tackle", metronome("bide"))
        assertEquals(1, turn.hits().size)
        assertNull(turn.mine.lock)
    }
}
