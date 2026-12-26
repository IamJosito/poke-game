package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.captures.NewPokemon
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The moves that protect their user and make who touches it pay, those of a side, Magic Coat and Snatch */
class GuardMovesTest : DuelTest() {
    private val punishing = listOf("baneful-bunker", "burning-bulwark", "kings-shield", "obstruct", "silk-trap", "spiky-shield")

    /** The rival, slower, attacks the guard of the player */
    private fun against(
        guard: String,
        attack: String,
        rival: NewPokemon = plain(SNORLAX, attack),
        change: (Combatant) -> Combatant = { it },
        random: Random = Unlucky(),
    ) = duel(plain(charizard, guard, "splash"), rival).withRival(change).play(guard, attack, random)

    @Test
    fun `they stop an attack, and those that touch pay for it`() {
        for (guard in punishing) {
            val touched = against(guard, "tackle")
            assertTrue(MessageKey.SHIELD_UP in touched.told(me) && MessageKey.SHIELDED in touched.told(me), guard)
            assertEquals(touched.mine.stats.hp, touched.mine.hp, guard)
            assertFalse(touched.theirs.lastFailed, guard)
            val max = touched.theirs.stats.hp
            when (guard) {
                "baneful-bunker" -> assertEquals(Status.POISON, touched.theirs.status)
                "burning-bulwark" -> assertEquals(Status.BURN, touched.theirs.status)
                "kings-shield" -> assertEquals(mapOf(Stat.ATTACK to -1), touched.theirs.stages)
                "obstruct" -> assertEquals(mapOf(Stat.DEFENSE to -2), touched.theirs.stages)
                "silk-trap" -> assertEquals(mapOf(Stat.SPEED to -1), touched.theirs.stages)
                else -> assertEquals(max / 8, touched.lostTo(DamageSource.SPIKY_SHIELD).single().amount)
            }
            val afar = against(guard, "surf")
            assertTrue(MessageKey.SHIELDED in afar.told(me), guard)
            assertNull(afar.theirs.status, guard)
            assertEquals(emptyMap(), afar.theirs.stages, guard)
            assertEquals(max, afar.theirs.hp, guard)
        }
    }

    @Test
    fun `what keeps the contact off spares the attacker, and so do its own defenses`() {
        for (guard in punishing) {
            val padded = against(guard, "tackle", plain(SNORLAX, "tackle").copy(heldItem = "protective-pads"))
            assertNull(padded.theirs.status, guard)
            assertEquals(emptyMap(), padded.theirs.stages, guard)
            assertEquals(padded.theirs.stats.hp, padded.theirs.hp, guard)
            val gloved = against(guard, "mega-punch", plain(SNORLAX, "mega-punch").copy(heldItem = "punching-glove"))
            assertEquals(gloved.theirs.stats.hp, gloved.theirs.hp, guard)
            assertEquals(emptyMap(), gloved.theirs.stages, guard)
        }
        assertNull(against("baneful-bunker", "tackle", able("immunity", SNORLAX, "tackle")).theirs.status)
        assertEquals(emptyMap(), against("kings-shield", "tackle", able("clear-body", SNORLAX, "tackle")).theirs.stages)
        val guarded = against("spiky-shield", "tackle", able("magic-guard", SNORLAX, "tackle"))
        assertEquals(emptyList(), guarded.lostTo(DamageSource.SPIKY_SHIELD))
    }

    @Test
    fun `Struggle touches them too, and the thorns may knock out`() {
        val struggling = duel(plain(charizard, "spiky-shield"), plain(SNORLAX, "tackle"))
            .withRival { user -> user.copy(hp = 1, moves = user.moves.map { it.copy(pp = 0) }) }
        val fallen = struggling.play("spiky-shield", BattleConfig.STRUGGLE)
        assertEquals(1, fallen.lostTo(DamageSource.SPIKY_SHIELD).size)
        assertEquals(Outcome.WON, fallen.state.outcome)
    }

    @Test
    fun `only the first and the last of them also stop status moves`() {
        for (guard in punishing) {
            val stops = guard == "baneful-bunker" || guard == "spiky-shield"
            assertEquals(stops, against(guard, "growl").mine.stages.isEmpty(), guard)
        }
        assertFalse(against("mat-block", "growl").mine.stages.isEmpty())
    }

    @Test
    fun `they share with Protect how hard it is to do it again`() {
        for (guard in punishing) {
            val first = duel(plain(charizard, "protect", guard), plain(SNORLAX, "splash")).play("protect")
            assertEquals(1, first.mine.guardStreak)
            assertTrue(first.state.play(guard).failed(), guard)
            val again = first.state.play(guard, random = Lucky())
            assertFalse(again.failed(), guard)
            assertEquals(2, again.mine.guardStreak, guard)
        }
        // This one is of its side, and has nothing to do with them
        val crafty = duel(plain(charizard, "protect", "crafty-shield"), plain(SNORLAX, "splash")).play("protect").state.play("crafty-shield")
        assertFalse(crafty.failed())
        assertEquals(0, crafty.mine.guardStreak)
        assertFalse(crafty.state.play("crafty-shield").failed())
    }

    @Test
    fun `they fail when nobody is left to act`() {
        for (guard in punishing + listOf("crafty-shield", "mat-block")) {
            val late = duel(plain(charizard, guard), plain(SNORLAX, "protect"))
                .withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }.play(guard, "protect")
            assertTrue(late.failed(), guard)
        }
    }

    @Test
    fun `Crafty Shield only stops status moves, even those Protect does not`() {
        for (move in listOf("growl", "roar", "confide")) {
            val state = teams(listOf(plain(charizard, "crafty-shield"), plain(RATTATA, "tackle")), listOf(plain(SNORLAX, move)))
            val held = state.play("crafty-shield", move)
            assertTrue(MessageKey.CRAFTY_SHIELD_HELD in held.told(me), move)
            assertEquals(0, held.state.player.active, move)
            assertEquals(emptyMap(), held.mine.stages, move)
        }
        assertEquals(1, against("crafty-shield", "tackle").lostTo(DamageSource.MOVE).size)
        // Nor what is for its own user
        assertEquals(mapOf(Stat.ATTACK to 2), against("crafty-shield", "swords-dance").theirs.stages)
    }

    @Test
    fun `Mat Block stops attacks, only as it comes out`() {
        val first = against("mat-block", "tackle")
        assertTrue(MessageKey.MAT_BLOCK_HELD in first.told(me))
        assertEquals(first.mine.stats.hp, first.mine.hp)
        val second = first.state.play("mat-block", "tackle")
        assertTrue(second.failed())
        assertEquals(1, second.lostTo(DamageSource.MOVE).size)
    }

    @Test
    fun `Feint lifts any of them, and pays nothing`() {
        for (guard in punishing) {
            val hit = against(guard, "feint")
            assertEquals(me, hit.lostTo(DamageSource.MOVE).single().side, guard)
            assertEquals(emptyMap(), hit.theirs.stages, guard)
            assertNull(hit.theirs.status, guard)
        }
    }

    @Test
    fun `Magic Coat gives back what is for its user`() {
        val growl = against("magic-coat", "growl")
        assertEquals(mapOf(Stat.ATTACK to -1), growl.theirs.stages)
        assertEquals(emptyMap(), growl.mine.stages)
        assertTrue(BattleEvent.Message(MessageKey.GIVEN_BACK, me, move = "growl") in growl.events)
        assertTrue(BattleEvent.MoveUsed(me, "growl", called = true) in growl.events)
        assertFalse(growl.theirs.lastFailed)
        val seeded = against("magic-coat", "leech-seed", change = { it.copy(lockTurns = 5) })
        assertFalse(seeded.mine.seeded)
        assertEquals(Status.POISON, against("magic-coat", "poison-gas", random = Always(50)).theirs.status)
        assertEquals(mapOf(Hazard.SPIKES to 1), against("magic-coat", "spikes").state.side(foe).hazards)
        // What it cannot give back goes on as usual
        assertEquals(1, against("magic-coat", "tackle").lostTo(DamageSource.MOVE).size)
        val danced = against("magic-coat", "swords-dance")
        assertEquals(mapOf(Stat.ATTACK to 2), danced.theirs.stages)
        assertEquals(emptyMap(), danced.mine.stages)
        // Only in its turn
        assertEquals(mapOf(Stat.ATTACK to -1), growl.state.play("splash", "growl").mine.stages)
    }

    @Test
    fun `Snatch steals what the other one does for itself, and only once`() {
        val stolen = against("snatch", "swords-dance")
        assertEquals(mapOf(Stat.ATTACK to 2), stolen.mine.stages)
        assertEquals(emptyMap(), stolen.theirs.stages)
        assertEquals(19, stolen.theirs.moves.single().pp)
        assertFalse(stolen.theirs.lastFailed)
        val healed = duel(plain(charizard, "snatch"), plain(SNORLAX, "recover")).withPlayer { it.copy(hp = 1) }
            .withRival { it.copy(hp = 1) }.play("snatch", "recover")
        assertEquals(1, healed.theirs.hp)
        assertEquals(1 + healed.mine.stats.hp / 2, healed.mine.hp)
        assertTrue(Barrier.REFLECT in against("snatch", "reflect").state.side(me).barriers)
        assertTrue(against("snatch", "substitute").mine.substitute > 0)
        // Not what is for the one in front, nor an attack
        assertEquals(mapOf(Stat.ATTACK to -1), against("snatch", "growl").mine.stages)
        assertEquals(1, against("snatch", "tackle").lostTo(DamageSource.MOVE).size)
        assertEquals(mapOf(Stat.ATTACK to 2), stolen.state.play("splash", "swords-dance").theirs.stages)
    }

    @Test
    fun `Pressure makes Snatch cost twice as much`() {
        val pressed = duel(plain(charizard, "snatch"), able("pressure", SNORLAX, "splash")).play("snatch")
        assertEquals(8, pressed.mine.moves.single().pp)
    }

    @Test
    fun `a stolen Healing Wish makes the thief faint`() {
        val state = teams(
            listOf(plain(charizard, "snatch"), plain(RATTATA, "tackle")),
            listOf(plain(SNORLAX, "healing-wish"), plain(RATTATA, "tackle")),
        )
        val stolen = state.play("snatch", "healing-wish")
        assertTrue(stolen.mine.fainted)
        assertFalse(stolen.theirs.fainted)
        assertEquals(setOf(me), stolen.state.wishes)
    }

    private fun thinker(vararg moves: String, foe: NewPokemon) =
        teams(listOf(foe), listOf(plain(charizard, *moves)), BattleRules(OpponentKind.TRAINER, Difficulty.HARD))

    private fun picks(state: BattleState, random: Random = Lucky()) = (BattleAi.action(state, random) as Action.UseMove).move

    /** What one that chooses at random may pick */
    private fun anything(state: BattleState) =
        (0..20).map { picks(state.copy(rules = state.rules.copy(difficulty = Difficulty.EASY)), Random(it)) }.toSet()

    @Test
    fun `a rival uses them when they may work, and when they are worth it`() {
        fun BattleState.after(move: String) = withPlayer { it.copy(lastUsed = move) }
        for (guard in punishing) {
            val state = thinker(guard, "ember", foe = plain(SNORLAX, "tackle"))
            assertEquals(guard, picks(state.after("tackle")), guard)
            assertEquals("ember", picks(state), guard)
            assertEquals("ember", picks(state.after("tackle").withRival { it.copy(guardStreak = 1) }), guard)
        }
        for (move in listOf("crafty-shield", "magic-coat", "snatch")) {
            assertEquals(setOf("ember"), anything(thinker(move, "ember", foe = plain(SNORLAX, "tackle"))), move)
        }
        for ((move, last) in mapOf("crafty-shield" to "growl", "magic-coat" to "growl", "snatch" to "recover")) {
            assertEquals(move, picks(thinker(move, "ember", foe = plain(SNORLAX, last, "tackle")).after(last)), move)
        }
        val mat = thinker("mat-block", "ember", foe = plain(SNORLAX, "tackle"))
        assertEquals("mat-block", picks(mat))
        assertEquals(setOf("ember"), anything(mat.withRival { it.copy(acted = true) }))
    }

    @Test
    fun `against a friend the attacker is told what it has lost`() {
        val state = teams(listOf(plain(charizard, "obstruct")), listOf(plain(SNORLAX, "tackle")), versusRules(false))
        val turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("obstruct"), foe to Action.UseMove("tackle")), Unlucky())
        assertTrue(StatChanged(me, Stat.DEFENSE, -2, -2) in turn.events.viewFor(foe))
    }
}
