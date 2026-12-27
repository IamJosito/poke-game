package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.pokedex.Pokedex
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class MoveRulesTest {
    /** A turn of [move] against a Rattata that only splashes */
    private fun use(move: String, attacker: Int = CHARMANDER, target: Int = RATTATA, lucky: Boolean = false) =
        battle(pokemon(attacker, 30, move), pokemon(target, 30, "splash")).turn(if (lucky) Lucky() else Unlucky())

    private fun TurnResult.dealt() = all<Damage>().filter { it.side == SideId.RIVAL }

    @Test
    fun `the chart multiplies both types of the defender`() {
        assertEquals(4.0, effectiveness("water", listOf("rock", "ground")))
        assertEquals(0.25, effectiveness("fire", listOf("water", "rock")))
        assertEquals(0.0, effectiveness("normal", listOf("ghost")))
        assertEquals(1.0, effectiveness("shadow", listOf("ghost")))
    }

    @Test
    fun `same type, weaknesses, criticals and burns change the damage`() {
        val state = battle(pokemon(CHARMANDER, 30, "ember"), pokemon(BULBASAUR, 30, "splash"))
        val attacker = state.player.current
        val defender = state.rival.current
        val neutral = damage(attacker, defender, 40, type = null, physical = true)

        assertEquals((neutral * 1.5).toInt(), damage(attacker, defender, 40, "fire", physical = true) / 2)
        assertTrue(damage(attacker, defender, 40, null, physical = true, critical = true) > neutral)
        assertEquals(neutral / 2, damage(attacker.copy(status = Status.BURN), defender, 40, null, physical = true))
        assertEquals(1, damage(attacker, defender, 1, "grass", physical = false))
    }

    @Test
    fun `a critical hit ignores the stages against it`() {
        val state = battle(pokemon(CHARMANDER, 30, "scratch"), pokemon(RATTATA, 30, "splash"))
        val weakened = state.player.current.copy(stages = mapOf(Stat.ATTACK to -6))
        val guarded = state.rival.current.copy(stages = mapOf(Stat.DEFENSE to 6))

        assertEquals(
            damage(state.player.current, state.rival.current, 40, null, physical = true, critical = true),
            damage(weakened, guarded, 40, null, physical = true, critical = true),
        )
    }

    @Test
    fun `effectiveness is told and an immune target takes nothing`() {
        assertEquals(listOf(Effectiveness(SideId.RIVAL, 2.0)), use("ember", target = BULBASAUR).all<Effectiveness>())
        val immune = use("scratch", target = GASTLY)
        assertTrue(Message(MessageKey.NO_EFFECT, SideId.RIVAL) in immune.events)
        assertTrue(immune.dealt().isEmpty())
    }

    @Test
    fun `a lucky hit is critical`() {
        assertEquals(listOf(Critical(SideId.RIVAL)), use("scratch", lucky = true).all<Critical>())
    }

    @Test
    fun `an inaccurate move misses`() {
        val result = use("thunder", target = SQUIRTLE)

        assertEquals(listOf(Missed(SideId.PLAYER)), result.all<Missed>())
        assertTrue(result.dealt().isEmpty())
    }

    @Test
    fun `accuracy and evasion stages move the chance to hit`() {
        val state = battle(pokemon(CHARMANDER, 30, "scratch"), pokemon(RATTATA, 30, "splash"))
        val self = state.player.current
        val foe = state.rival.current.copy(stages = mapOf(Stat.EVASION to 1))

        assertEquals(75, hitChance(Pokedex.move("scratch"), self, foe))
        assertNull(hitChance(Pokedex.move("swords-dance"), self, foe))
    }

    @Test
    fun `stat moves raise the user or lower the foe, up to six stages`() {
        assertEquals(listOf(StatChanged(SideId.PLAYER, Stat.ATTACK, 2, 2)), use("swords-dance").all<StatChanged>())
        assertEquals(listOf(StatChanged(SideId.RIVAL, Stat.ATTACK, -1, -1)), use("growl").all<StatChanged>())

        val capped = battle(pokemon(CHARMANDER, 30, "swords-dance"), pokemon(RATTATA, 30, "splash"))
            .withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 6)) }
            .turn()
        assertEquals(listOf(StatChanged(SideId.PLAYER, Stat.ATTACK, 0, 6)), capped.all<StatChanged>())
    }

    @Test
    fun `stages change the stats and leave with the Pokémon`() {
        val state = battle(pokemon(CHARMANDER, 30, "scratch"), pokemon(RATTATA, 30, "splash"))
        val fast = state.player.current.copy(stages = mapOf(Stat.SPEED to 2))

        assertEquals(state.player.current.stats.speed * 2, fast.speed())
        assertEquals(0, fast.recalled().stage(Stat.SPEED))
    }

    @Test
    fun `secondary effects follow their chance`() {
        assertTrue(use("crunch", lucky = true).all<StatChanged>().isNotEmpty())
        assertTrue(use("crunch").all<StatChanged>().isEmpty())
    }

    @Test
    fun `moves that lower their own stats do it to the user`() {
        assertEquals(setOf(SideId.PLAYER), use("close-combat", lucky = true).all<StatChanged>().map { it.side }.toSet())
    }

    @Test
    fun `several hits each take HP`() {
        assertEquals(2, use("double-kick", lucky = true).dealt().size)
        // So accurate that it cannot miss with the highest roll, which also gives the most hits
        val sure = battle(pokemon(CHARMANDER, 30, "fury-attack"), pokemon(GEODUDE, 30, "splash"))
            .withPlayer { it.copy(stages = mapOf(Stat.ACCURACY to 6)) }
            .turn()
        assertEquals(5, sure.dealt().size)
        assertEquals(2, use("fury-attack", lucky = true).dealt().size)
    }

    @Test
    fun `draining heals and recoil hurts the user`() {
        val drain = battle(pokemon(BULBASAUR, 30, "absorb"), pokemon(SQUIRTLE, 30, "splash"))
            .withPlayer { it.copy(hp = 10) }
            .turn()
        assertEquals(drain.dealt().single().amount / 2, drain.all<Heal>().single().amount)

        val recoil = use("double-edge")
        assertEquals(DamageSource.RECOIL, recoil.all<Damage>().last().source)
    }

    @Test
    fun `healing moves fail with full HP`() {
        assertTrue(Message(MessageKey.FAILED, SideId.PLAYER) in use("recover").events)

        val hurt = battle(pokemon(CHARMANDER, 30, "recover"), pokemon(RATTATA, 30, "splash"))
            .withPlayer { it.copy(hp = 1) }
            .turn()
        assertEquals(hurt.state.player.current.stats.hp / 2, hurt.all<Heal>().single().amount)
    }

    @Test
    fun `flinching takes the turn of the slower one`() {
        val result = battle(pokemon(RATTATA, 30, "bite"), pokemon(RATTATA, 30, "tackle")).turn(Lucky())

        assertTrue(Message(MessageKey.FLINCHED, SideId.RIVAL) in result.events)
    }

    @Test
    fun `some moves without power take a fixed damage`() {
        assertEquals(30, use("seismic-toss").dealt().single().amount)
        val half = use("super-fang", lucky = true)
        assertEquals(half.state.rival.current.stats.hp / 2, half.dealt().single().amount)
    }

    @Test
    fun `every move somebody can use does something the engine knows`() {
        val playable = Pokedex.species.flatMap { Pokedex.learnableMoves(it.id, 100) }.toSet()
        val fixed = BattleConfig.LEVEL_DAMAGE + BattleConfig.HALF_DAMAGE + PARRYING_MOVES + setOf(
            "electro-ball", "endeavor", FINAL_GAMBIT, "flail", "gyro-ball", "heavy-slam", "low-kick", "reversal", "spit-up",
            FLING, NATURAL_GIFT, "grass-knot", "heat-crash", PSYWAVE, "beat-up", "hard-press", "magnitude", "punishment",
            "trump-card", "wring-out", "crush-grip",
            BIDE, PRESENT,
        ) + RETURNING + BattleConfig.SET_DAMAGE.keys
        val own = BattleConfig.DRIVING_OUT + FOE_EFFECT_MOVES + SELF_MOVES + COPY_MOVES + CALLING_MOVES + ITEM_MOVES +
            STAT_MOVES + CURING_MOVES + NATURE_MOVES + HAUNTING_MOVES +
            setOf(TEATIME, "splash", BattleConfig.TRANSFORM, BattleConfig.TELEPORT, "chilly-reception", "instruct")
        val without = playable.map(Pokedex::move).filterNot { it.id in own || isFieldMove(it) || isSideMove(it) }.filter {
            if (it.damageClass == "status") {
                it.effect.ailment == null && it.effect.healing == 0 && it.effect.statChanges.isEmpty()
            } else {
                it.power == null && it.id !in fixed && !it.knocksOut
            }
        }

        assertEquals(emptyList(), without.map { it.id })
        assertTrue(Pokedex.species.none { species ->
            Pokedex.movesAt(species.id, 100).any { it in Pokedex.disabledMoves }
        })
    }
}
