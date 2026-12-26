package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Assist, Mirror Move, Nature Power and Instruct, and what none of the calling moves can bring out */
class CallingMovesTest : DuelTest() {
    private fun TurnResult.used(side: SideId = me) = all<MoveUsed>().filter { it.side == side }.map { it.move }
    private fun after(move: String): (Combatant) -> Combatant = { it.copy(lastMove = move, lastUsed = move) }

    // Assist

    @Test
    fun `Assist uses any move of the rest of the team, fainted or not, but for the ones it cannot`() {
        fun helped(value: Int, vararg others: NewPokemon) = teams(listOf(plain(charizard, "assist", "ember")) + others, listOf(plain(SNORLAX, "splash")))
            .let { state -> state.copy(player = state.player.copy(members = state.player.members.mapIndexed { index, it -> if (index == 1) it.copy(hp = 0) else it })) }
            .play("assist", random = Always(value))
        val team = arrayOf(plain(RATTATA, "protect", "tackle", "fly"), plain(PIKACHU, "swift", "metronome", "assist"))
        assertEquals(listOf("assist", "tackle"), helped(0, *team).used())
        assertEquals(listOf("assist", "swift"), helped(1, *team).used())
        assertEquals(listOf("assist", "swift"), helped(9, *team).used())
        assertTrue(helped(0, plain(RATTATA, "protect", "assist", "mirror-move")).failed())
        assertTrue(duel(plain(charizard, "assist", "ember")).play("assist").failed())
        // Only its own PP go
        val turn = helped(1, *team)
        assertEquals(19, turn.mine.moves.first().pp)
        assertEquals(20, turn.state.player.members[2].moves.first().pp)
    }

    // Mirror Move

    @Test
    fun `Mirror Move gives back the last move of the one in front`() {
        fun mirrored(last: String?) = duel(plain(charizard, "mirror-move"), plain(SNORLAX, "splash", "ember", "protect"))
            .withRival { if (last == null) it else after(last)(it) }.play("mirror-move")
        assertEquals(listOf("mirror-move", "ember"), mirrored("ember").used())
        assertEquals(listOf("mirror-move", "growl"), mirrored("growl").used())
        for (last in listOf(null, "protect", "swords-dance", "metronome", "counter", "future-sight", "mirror-move", BattleConfig.STRUGGLE)) {
            assertTrue(mirrored(last).failed(), "$last")
        }
        // In the same turn, when it goes last
        val slow = duel(plain(GEODUDE, "mirror-move"), plain(charizard, "ember")).play("mirror-move", "ember")
        assertEquals(listOf("mirror-move", "ember"), slow.used())
        // One that needs two turns goes on by itself in the next one
        assertEquals(3, mirrored("fly").state.turn)
    }

    // Nature Power

    @Test
    fun `Nature Power turns into a move of the terrain there is`() {
        fun used(terrain: Terrain?) = duel(plain(charizard, "nature-power"), plain(SNORLAX, "splash"))
            .copy(terrain = terrain?.let { TerrainState(it, 5) }).play("nature-power").used().last()
        assertEquals("tri-attack", used(null))
        assertEquals("thunderbolt", used(Terrain.ELECTRIC))
        assertEquals("energy-ball", used(Terrain.GRASSY))
        assertEquals("moonblast", used(Terrain.MISTY))
        assertEquals("psychic", used(Terrain.PSYCHIC))
    }

    // Instruct

    @Test
    fun `Instruct makes the one in front use its last move again at once, which costs it PP`() {
        val state = duel(plain(charizard, "instruct"), plain(SNORLAX, "splash", "tackle")).withRival(after("tackle"))
        val turn = state.play("instruct", "splash")
        assertTrue(Message(MessageKey.INSTRUCTED, foe, move = "tackle") in turn.events)
        // And then it still does what it was going to do
        assertEquals(listOf("tackle", "splash"), turn.used(foe))
        assertEquals(Pokedex.move("tackle").pp - 1, turn.theirs.moves[1].pp)
        val late = duel(plain(GEODUDE, "instruct"), plain(charizard, "tackle")).play("instruct", "tackle")
        assertEquals(listOf("tackle", "tackle"), late.used(foe))
        // It has to be able to
        val asleep = state.withRival { it.copy(status = Status.SLEEP, statusTurns = 4) }.play("instruct")
        assertEquals(emptyList(), asleep.used(foe))
    }

    @Test
    fun `Instruct fails without a move it can have repeated`() {
        fun with(last: String?, action: String = "splash", change: (Combatant) -> Combatant = { it }) =
            duel(plain(charizard, "instruct"), plain(SNORLAX, "splash", "tackle", "focus-punch", last ?: "ember"))
                .withRival { change(if (last == null) it else after(last)(it)) }.play("instruct", action)
        assertTrue(with(null).failed())
        for (last in listOf("hyper-beam", "solar-beam", "outrage", "metronome", "assist", "instruct", "transform", "uproar", "rollout")) {
            assertTrue(with(last).failed(), last)
        }
        // It no longer knows it, has no PP for it or is concentrating
        assertTrue(with("swift") { it.copy(moves = it.moves.take(3)) }.failed())
        assertTrue(with("swift") { user -> user.copy(moves = user.moves.map { if (it.id == "swift") it.copy(pp = 0) else it }) }.failed())
        assertTrue(with("tackle", "focus-punch").failed())
        val guarded = duel(plain(charizard, "instruct"), plain(SNORLAX, "protect", "tackle")).withRival(after("tackle")).play("instruct", "protect")
        assertEquals(listOf("protect"), guarded.used(foe))
        val covered = with("tackle") { it.copy(substitute = 20) }
        assertEquals(listOf("tackle", "splash"), covered.used(foe))
    }

    @Test
    fun `who leaves with an instructed move has nothing else to do in the turn`() {
        val state = teams(
            listOf(plain(charizard, "instruct")),
            listOf(plain(SNORLAX, "u-turn", "tackle"), plain(RATTATA, "splash")),
        ).withRival(after("u-turn"))
        val turn = state.play("instruct", "tackle")
        assertEquals(1, turn.state.rival.active)
        assertEquals(listOf("u-turn"), turn.used(foe))
        // Between friends, the one that leaves chooses who comes out before the turn goes on
        val versus = BattleEngine.playVersus(
            state.copy(rules = versusRules(false)),
            mapOf(me to Action.UseMove("instruct"), foe to Action.UseMove("tackle")),
            Unlucky(),
        ).state
        assertEquals(setOf(foe), versus.awaiting)
        val after = BattleEngine.playVersus(versus, mapOf(foe to Action.Switch(1)), Unlucky())
        assertEquals(Phase.CHOOSING, after.state.phase)
        assertEquals(emptyList(), after.used(foe))
    }

    @Test
    fun `an instructed move that makes the other one leave does not cost its user the turn`() {
        val state = teams(
            listOf(plain(charizard, "instruct").copy(heldItem = "eject-button"), plain(RATTATA, "splash")),
            listOf(plain(SNORLAX, "tackle", "growl")),
        ).withRival(after("tackle"))
        val stopped = state.play("instruct", "growl")
        assertEquals(Phase.REPLACING, stopped.state.phase)
        assertEquals(listOf("tackle"), stopped.used(foe))
        val after = BattleEngine.replace(stopped.state, 1, Unlucky())
        assertEquals(listOf("growl"), after.used(foe))
        assertEquals(-1, after.mine.stage(Stat.ATTACK))
    }

    // What they cannot use

    @Test
    fun `the calling moves neither bring each other out nor are copied`() {
        val calling = listOf("assist", "mirror-move", "nature-power")
        assertTrue((calling + "celebrate" + "instruct").none { it in METRONOME_MOVES })
        for (move in listOf("trick-room", "defog", "happy-hour", "hail", "sticky-web", "ion-deluge")) assertTrue(move in METRONOME_MOVES, move)
        for (move in calling + "celebrate") {
            assertTrue(duel(plain(charizard, "copycat")).copy(lastMove = move).play("copycat").failed(), "copycat $move")
            val mimic = duel(plain(charizard, "mimic"), plain(SNORLAX, "splash")).withRival(after(move)).play("mimic")
            assertTrue(mimic.failed(), "mimic $move")
            val asleep = duel(plain(charizard, "sleep-talk", move)).withPlayer { it.copy(status = Status.SLEEP, statusTurns = 4) }.play("sleep-talk")
            assertTrue(asleep.failed(), "sleep talk $move")
        }
        for (move in calling) {
            val encore = duel(plain(charizard, "encore"), plain(SNORLAX, move, "splash")).withRival(after(move)).play("encore")
            assertTrue(encore.failed(), "encore $move")
        }
        // These two can be repeated
        for (move in listOf("celebrate", "instruct")) {
            val encore = duel(plain(charizard, "encore"), plain(SNORLAX, move, "splash")).withRival(after(move)).play("encore")
            assertEquals(move, encore.theirs.encored?.move)
        }
    }

    // The rival

    @Test
    fun `the rival calls other moves when there is something good to call`() {
        fun choices(rival: NewPokemon, difficulty: Difficulty = Difficulty.HARD, mate: NewPokemon = plain(PIKACHU, "swift"), change: (BattleState) -> BattleState = { it }): Set<String> {
            val state = change(teams(listOf(plain(GEODUDE, "tackle", "surf")), listOf(rival, mate), TRAINER.copy(difficulty = difficulty)))
            return (0..60).map { (BattleAi.action(state, Random(it)) as Action.UseMove).move }.toSet()
        }
        assertTrue("assist" in choices(plain(charizard, "assist", "growl")))
        assertFalse("assist" in choices(plain(charizard, "assist", "ember"), Difficulty.EASY, plain(PIKACHU, "protect")))
        assertFalse("mirror-move" in choices(plain(charizard, "mirror-move", "ember"), Difficulty.EASY))
        assertTrue("mirror-move" in choices(plain(charizard, "mirror-move", "growl")) { it.withPlayer(after("surf")) })
        assertFalse("instruct" in choices(plain(charizard, "instruct", "ember"), Difficulty.EASY) { it.withPlayer(after("tackle")) })
        // With grass under its feet it hits harder than with its fire
        val grass = choices(plain(charizard, "nature-power", "ember")) { it.copy(terrain = TerrainState(Terrain.GRASSY, 3)) }
        assertEquals(setOf("nature-power"), grass)
        assertFalse("nature-power" in choices(plain(charizard, "nature-power", "surf")))
        val costly = choices(plain(charizard, "instruct", "growl")) { state ->
            state.withPlayer { after("steel-beam")(it).copy(moves = listOf(BattleMove("steel-beam", 5, 5)), hp = it.stats.hp / 3) }
        }
        assertTrue("instruct" in costly)
    }
}
