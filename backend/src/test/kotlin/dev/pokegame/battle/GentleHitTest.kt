package dev.pokegame.battle

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The rival of a battle with Gentle Hit on stays with 1 HP, whatever the player or the field do to it */
class GentleHitTest : DuelTest() {
    private val wild = BattleRules(OpponentKind.WILD, canFlee = true, catching = CatchRules())

    /** Nothing the wild one does to itself is held back */
    private val itsOwn = setOf(DamageSource.RECOIL, DamageSource.SELF_DESTRUCT, DamageSource.CRASH, DamageSource.SACRIFICE, DamageSource.OWN_ITEM)

    private fun meet(
        player: List<String> = listOf("splash"),
        rival: List<String> = listOf("splash"),
        rivalId: Int = GEODUDE,
        floor: Int = 1,
    ) = teams(
        listOf(plain(charizard, *player.toTypedArray())),
        listOf(plain(rivalId, *rival.toTypedArray())),
        wild,
    ).copy(rivalFloor = floor)

    private fun left(state: BattleState, source: DamageSource, side: SideId = foe): Int {
        val turn = BattleTurn(state, Unlucky())
        turn.hurt(side, 9999, source)
        return turn.active(side).hp
    }

    @Test
    fun `whatever hurts the wild one leaves it with 1 HP, but what it does to itself`() {
        for (source in DamageSource.entries) {
            assertEquals(if (source in itsOwn) 0 else 1, left(meet(), source), source.name)
            // Without the switch everything knocks it out, and the player is never held up
            assertEquals(0, left(meet(floor = 0), source), source.name)
            assertEquals(0, left(meet(), source, me), source.name)
        }
    }

    @Test
    fun `an item it has been handed does not knock it out, and its own Perish Song does`() {
        val handed = meet().withRival { it.copy(itemOwner = ItemOwner(me, 0)) }
        assertEquals(1, left(handed, DamageSource.OWN_ITEM))
        val sung = meet().withRival { it.copy(volatiles = it.volatiles + Volatile.SINGER) }
        assertEquals(0, left(sung, DamageSource.PERISH_SONG))
    }

    @Test
    fun `a move, one that hits several times and one that knocks out leave it with 1 HP`() {
        for (move in listOf("flamethrower", "fury-swipes", "fissure", "double-edge")) {
            val weak = meet(player = listOf(move)).withRival { it.copy(hp = 2) }

            val played = weak.play(move, random = Lucky())

            assertEquals(1, played.theirs.hp, move)
            assertEquals(Phase.CHOOSING, played.state.phase, move)
            // Once there it takes nothing more
            assertEquals(1, played.state.play(move, random = Lucky()).theirs.hp, move)
        }
    }

    @Test
    fun `poison, burn, seeds, traps and weather leave it with 1 HP at the end of a turn`() {
        val cases = listOf<(Combatant) -> Combatant>(
            { it.copy(status = Status.POISON) },
            { it.copy(status = Status.BURN) },
            { it.copy(seeded = true) },
            { it.copy(trapTurns = 4) },
        )
        for (left in cases) {
            val played = meet().withRival { left(it).copy(hp = 2) }.play("splash")
            assertEquals(1, played.theirs.hp)
            assertTrue(!played.state.player.beaten && played.state.phase == Phase.CHOOSING)
        }
        val stormy = meet(player = listOf("sandstorm", "splash"), rivalId = SNORLAX).withRival { it.copy(hp = 2) }
        assertEquals(1, stormy.play("sandstorm").theirs.hp)
    }

    @Test
    fun `it faints all the same by the recoil of its own move and by blowing itself up`() {
        val reckless = meet(rival = listOf("double-edge")).withRival { it.copy(hp = 1) }
        assertTrue(reckless.play("splash", "double-edge").theirs.fainted)
        val bomb = meet(rival = listOf("explosion")).withRival { it.copy(hp = 1) }
        assertTrue(bomb.play("splash", "explosion").theirs.fainted)
    }

    @Test
    fun `hurting itself in its confusion leaves it with 1 HP`() {
        val confused = meet().withRival { it.copy(hp = 1, confusion = 3) }

        val played = confused.play("splash", random = Lucky())

        assertTrue(MessageKey.HURT_ITSELF in played.told(foe), played.events.toString())
        assertEquals(1, played.theirs.hp)
        assertTrue(played.lostTo(DamageSource.CONFUSION).isEmpty())
    }

    @Test
    fun `it faints all the same by a move that costs it HP or knocks it out when used`() {
        for (move in listOf("memento", "healing-wish", "final-gambit", "self-destruct")) {
            val giving = teams(
                listOf(plain(charizard, "splash")),
                // Healing Wish needs somebody to wait for it
                List(2) { plain(GEODUDE, move) },
                wild,
            ).copy(rivalFloor = 1)

            assertTrue(giving.play("splash", move).state.rival.members.first().fainted, move)
        }
    }

    @Test
    fun `the Perish Song of the player leaves it with 1 HP, and its own knocks it out`() {
        /** Two of the player, so the battle goes on once the first one falls to the song */
        fun sing(player: String, rival: String): BattleState {
            var state = teams(
                List(2) { plain(charizard, player, "splash") },
                listOf(plain(GEODUDE, rival, "splash")),
                wild,
            ).copy(rivalFloor = 1)
            state = state.play(player, rival).state
            repeat(3) { state = state.play("splash").state }
            return state
        }

        assertEquals(1, sing("perish-song", "splash").rival.current.hp)
        assertTrue(sing("splash", "perish-song").rival.current.fainted)
    }
}
