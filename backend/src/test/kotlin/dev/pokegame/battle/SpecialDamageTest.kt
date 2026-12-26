package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.pokedex.Pokedex
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val PIDGEY = 16
private const val DIGLETT = 50
private const val ONIX = 95

class SpecialDamageTest : DuelTest() {
    private fun power(move: String, user: Combatant, target: Combatant, speed: Int = 0, foeSpeed: Int = 0) =
        variedPower(Pokedex.move(move), user, target, speed, foeSpeed)

    private val somebody = combatant(plain(RATTATA, "tackle"))

    private fun weighing(id: Int) = combatant(plain(id, "tackle"))

    private fun chance(move: String, user: Combatant, target: Combatant) = hitChance(Pokedex.move(move), user, target)

    private fun Combatant.atLevel(level: Int) = copy(pokemon = pokemon.copy(level = level))

    // Power

    @Test
    fun `Flail and Reversal are stronger the fewer HP are left`() {
        val user = somebody.copy(stats = somebody.stats.copy(hp = 480))
        val powers = listOf(480 to 20, 330 to 20, 329 to 40, 170 to 40, 169 to 80, 100 to 80, 99 to 100, 50 to 100, 49 to 150, 20 to 150, 19 to 200, 1 to 200)
        for (move in listOf("flail", "reversal")) for ((hp, power) in powers) {
            assertEquals(power, power(move, user.copy(hp = hp), somebody), "$move with $hp")
        }
        val state = duel(plain(charizard, "flail"), plain(SNORLAX, "splash"))
        val full = state.play("flail").lostTo(DamageSource.MOVE).single().amount
        val weak = state.withPlayer { it.copy(hp = 1) }.play("flail").lostTo(DamageSource.MOVE).single().amount
        assertTrue(weak > 8 * full)
    }

    @Test
    fun `Electro Ball goes by how much faster its user is and Gyro Ball by how much slower`() {
        val balls = listOf(99 to 40, 100 to 60, 199 to 60, 200 to 80, 300 to 120, 400 to 150, 900 to 150)
        for ((speed, power) in balls) assertEquals(power, power("electro-ball", somebody, somebody, speed, 100))
        val spins = listOf(100 to 26, 200 to 51, 50 to 13, 1000 to 150)
        for ((speed, power) in spins) assertEquals(power, power("gyro-ball", somebody, somebody, 100, speed))
    }

    @Test
    fun `the speeds that count are those of the battle, with stages, paralysis and Tailwind`() {
        fun dealt(change: (BattleState) -> BattleState) = change(duel(plain(charizard, "electro-ball"), plain(SNORLAX, "splash")))
            .play("electro-ball").lostTo(DamageSource.MOVE).single().amount
        val usual = dealt { it }
        assertTrue(dealt { s -> s.withRival { it.copy(stages = mapOf(Stat.SPEED to 6)) } } < usual)
        assertTrue(dealt { s -> s.withRival { it.copy(status = Status.PARALYSIS) } } > usual)
        assertTrue(dealt { it.copy(sides = mapOf(foe to SideState(mapOf(Barrier.TAILWIND to 3)))) } < usual)
    }

    @Test
    fun `Heavy Slam compares the weights and Low Kick looks at that of its target`() {
        val slams = mapOf(SNORLAX to 40, ONIX to 60, 131 to 60, 87 to 80, charizard to 120, DIGLETT to 120)
        for ((id, power) in slams) assertEquals(power, power("heavy-slam", weighing(SNORLAX), weighing(id)), "$id")
        assertEquals(40, power("heavy-slam", weighing(DIGLETT), weighing(SNORLAX)))
        val kicks = mapOf(SNORLAX to 120, ONIX to 120, 87 to 100, charizard to 80, 137 to 60, GEODUDE to 40, PIDGEY to 20)
        for ((id, power) in kicks) assertEquals(power, power("low-kick", somebody, weighing(id)), "$id")
        val into = Transformation(SNORLAX, false, NO_ABILITY, somebody.moves, somebody.stats)
        assertEquals(120, power("low-kick", somebody, somebody.copy(transformed = into)))
    }

    @Test
    fun `Heavy Slam hits a minimized one twice as hard`() {
        val state = duel(plain(charizard, "heavy-slam"), plain(SNORLAX, "splash"))
        val usual = state.play("heavy-slam").lostTo(DamageSource.MOVE).single().amount
        val small = state.withRival { it.copy(volatiles = setOf(Volatile.MINIMIZED)) }.play("heavy-slam")
        assertTrue(small.lostTo(DamageSource.MOVE).single().amount in 2 * usual - 3..2 * usual + 3)
    }

    @Test
    fun `every species weighs what PokeAPI says`() {
        assertEquals(listOf(69, 60, 4600, 1), listOf(BULBASAUR, PIKACHU, SNORLAX, GASTLY).map { Pokedex.species(it).weight })
        assertTrue(Pokedex.species.all { it.weight > 0 })
    }

    @Test
    fun `Spit Up uses all that is stockpiled, and the defenses go back`() {
        val state = duel(plain(charizard, "stockpile", "spit-up"), plain(SNORLAX, "splash"))
        assertTrue(state.play("spit-up").failed())

        val twice = state.play("stockpile").state.play("stockpile")
        assertEquals(mapOf(Stat.DEFENSE to 2, Stat.SPECIAL_DEFENSE to 2), twice.mine.stages)
        val spat = twice.state.play("spit-up")
        assertEquals(0, spat.mine.stockpile)
        assertEquals(emptyMap(), spat.mine.stockpileRaises)
        assertEquals(0, spat.mine.stage(Stat.DEFENSE))
        assertEquals(0, spat.mine.stage(Stat.SPECIAL_DEFENSE))
        assertEquals(listOf(MessageKey.STOCKPILE_ENDED), spat.told(me))
        val once = state.play("stockpile").state.play("spit-up").lostTo(DamageSource.MOVE).single().amount
        assertTrue(spat.lostTo(DamageSource.MOVE).single().amount in 2 * once - 3..2 * once + 3)
        assertEquals(200, power("spit-up", somebody.copy(stockpile = 2), somebody))
    }

    @Test
    fun `Spit Up only takes back what Stockpile had raised, also when it is stopped`() {
        val high = duel(plain(charizard, "stockpile", "spit-up"), plain(GEODUDE, "splash", "protect"))
            .withPlayer { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.play("stockpile").state
        assertEquals(mapOf(Stat.SPECIAL_DEFENSE to 1), high.player.current.stockpileRaises)
        val stopped = high.play("spit-up", "protect")
        assertTrue(MessageKey.SHIELDED in stopped.told(foe))
        assertEquals(6, stopped.mine.stage(Stat.DEFENSE))
        assertEquals(0, stopped.mine.stage(Stat.SPECIAL_DEFENSE))
        assertEquals(0, stopped.mine.stockpile)
    }

    // Damage that does not use the formula

    @Test
    fun `Endeavor leaves the target with the HP of its user`() {
        val state = duel(plain(charizard, "endeavor")).withPlayer { it.copy(hp = 7) }
        assertEquals(7, state.play("endeavor").theirs.hp)

        val healthier = state.withRival { it.copy(hp = 7) }.play("endeavor")
        assertTrue(MessageKey.NO_EFFECT in healthier.told(foe))
        assertEquals(7, healthier.theirs.hp)
        val ghost = duel(plain(charizard, "endeavor"), plain(GASTLY, "splash")).withPlayer { it.copy(hp = 7) }
        assertTrue(ghost.play("endeavor").lostTo(DamageSource.MOVE).isEmpty())
    }

    @Test
    fun `Final Gambit takes as much HP as its user had, which faints`() {
        val state = teams(
            listOf(plain(charizard, "final-gambit"), plain(RATTATA, "splash")), listOf(plain(SNORLAX, "splash")),
        ).withPlayer { it.copy(hp = 30) }
        val turn = state.play("final-gambit")
        assertEquals(30, turn.lostTo(DamageSource.MOVE).single().amount)
        assertEquals(Fainted(me, FINAL_GAMBIT), turn.all<Fainted>().single())
        assertEquals(Phase.REPLACING, turn.state.phase)
    }

    @Test
    fun `nobody faints for a Final Gambit that does not hit`() {
        val state = duel(plain(charizard, "final-gambit"), plain(GEODUDE, "protect"))
        assertFalse(state.play("final-gambit", "protect").mine.fainted)
        assertFalse(duel(plain(charizard, "final-gambit"), plain(GASTLY, "splash")).play("final-gambit").mine.fainted)
    }

    @Test
    fun `who uses Final Gambit loses when the last two fall with it`() {
        val mine = duel(plain(charizard, "final-gambit"), plain(RATTATA, "splash")).play("final-gambit")
        assertEquals(Outcome.LOST, mine.state.outcome)
        assertEquals(2, mine.all<Fainted>().size)
        val theirs = duel(plain(RATTATA, "splash"), plain(charizard, "final-gambit")).play("splash", "final-gambit")
        assertEquals(Outcome.WON, theirs.state.outcome)

        val friends = teams(listOf(plain(RATTATA, "splash")), listOf(plain(charizard, "final-gambit")), versusRules(false))
        val turn = BattleEngine.playVersus(
            friends, mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("final-gambit")), Unlucky(),
        )
        assertEquals(Outcome.WON, turn.state.outcome)
    }

    @Test
    fun `both choose who comes out when a Final Gambit takes the two with others left`() {
        val friends = teams(
            listOf(plain(RATTATA, "splash"), plain(GEODUDE, "splash")),
            listOf(plain(charizard, "final-gambit"), plain(GEODUDE, "splash")),
            versusRules(false),
        )
        val turn = BattleEngine.playVersus(
            friends, mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("final-gambit")), Unlucky(),
        )
        assertEquals(setOf(me, foe), turn.state.awaiting)
    }

    @Test
    fun `Counter gives back twice a physical hit and Mirror Coat a special one`() {
        val state = duel(plain(charizard, "counter", "mirror-coat"), plain(SNORLAX, "tackle", "ember", "splash"))
        val countered = state.play("counter", "tackle")
        val (hit, back) = countered.lostTo(DamageSource.MOVE)
        assertEquals(me to foe, hit.side to back.side)
        assertEquals(2 * hit.amount, back.amount)
        val coated = state.play("mirror-coat", "ember").lostTo(DamageSource.MOVE)
        assertEquals(2 * coated[0].amount, coated[1].amount)

        assertTrue(state.play("counter", "ember").failed())
        assertTrue(state.play("mirror-coat", "tackle").failed())
        assertTrue(state.play("counter", "splash").failed())
        // It is not a hit of this turn
        assertTrue(countered.state.play("counter", "splash").failed())
    }

    @Test
    fun `Counter gives back the last of several hits, and does nothing to a Ghost`() {
        val twice = duel(plain(charizard, "counter"), plain(SNORLAX, "double-kick"))
            .play("counter", "double-kick").lostTo(DamageSource.MOVE)
        assertEquals(3, twice.size)
        assertEquals(2 * twice[1].amount, twice[2].amount)

        val ghost = duel(plain(charizard, "counter"), plain(GASTLY, "tackle")).play("counter", "tackle")
        assertEquals(listOf(MessageKey.NO_EFFECT), ghost.told(foe))
        assertEquals(ghost.theirs.stats.hp, ghost.theirs.hp)
    }

    @Test
    fun `Counter also answers Struggle, and Protect stops it`() {
        val struggling = duel(plain(charizard, "counter"), plain(SNORLAX, "tackle"))
            .withRival { it.copy(moves = listOf(BattleMove("tackle", 0, 35))) }
        val hits = struggling.play("counter", "tackle").lostTo(DamageSource.MOVE)
        assertEquals(2 * hits[0].amount, hits[1].amount)
        assertEquals(-5, Pokedex.move("counter").priority)
        assertFalse("counter" in BattleConfig.UNPROTECTED || "mirror-coat" in BattleConfig.UNPROTECTED)
    }

    // One-hit knockouts

    @Test
    fun `a one-hit knockout takes all the HP and says so`() {
        for (move in listOf("fissure", "guillotine", "horn-drill", "sheer-cold")) {
            val turn = duel(plain(charizard, move), plain(RATTATA, "splash")).play(move, random = Lucky())
            assertEquals(turn.theirs.stats.hp, turn.lostTo(DamageSource.MOVE).single().amount, move)
            assertTrue(MessageKey.OHKO in turn.told(foe), move)
            assertTrue(turn.all<BattleEvent.Critical>().isEmpty())
            assertEquals(Outcome.WON, turn.state.outcome)
        }
        assertEquals(1, duel(plain(charizard, "fissure"), plain(RATTATA, "splash")).play("fissure").all<Missed>().size)
    }

    @Test
    fun `its accuracy goes up with the difference of levels, whatever the stages`() {
        val user = combatant(plain(charizard, "fissure"))
        for (move in listOf("fissure", "guillotine", "horn-drill")) {
            assertEquals(30, chance(move, user, somebody))
            assertEquals(50, chance(move, user, somebody.atLevel(30)))
        }
        assertEquals(20, chance("sheer-cold", user, somebody))
        assertEquals(30, chance("sheer-cold", weighing(131), somebody))
        val evasive = somebody.copy(stages = mapOf(Stat.EVASION to 6))
        assertEquals(30, chance("fissure", user.copy(stages = mapOf(Stat.ACCURACY to -6)), evasive))
        assertEquals(30, chance("fissure", user.copy(volatiles = setOf(Volatile.HEAVY)), evasive))
        assertNull(chance("fissure", user.copy(abilityOverride = "no-guard"), evasive))
        assertNull(chance("fissure", user.copy(lockTurns = 1), evasive))
    }

    @Test
    fun `it does nothing to a higher level, to Sturdy nor to the types that ignore it`() {
        fun turn(move: String, target: Int, ability: String = NO_ABILITY, level: Int = 50) = duel(
            plain(charizard, move), pokemon(target, level, "splash").copy(ability = ability),
        ).play(move, random = Lucky())
        val higher = turn("fissure", RATTATA, level = 51)
        assertTrue(MessageKey.NO_EFFECT in higher.told(foe))
        assertEquals(higher.theirs.stats.hp, higher.theirs.hp)
        val sturdy = turn("fissure", RATTATA, "sturdy")
        assertEquals("sturdy", sturdy.all<Ability>().single().ability)
        assertFalse(sturdy.theirs.fainted)
        assertFalse(turn("fissure", PIDGEY).theirs.fainted)
        assertFalse(turn("guillotine", GASTLY).theirs.fainted)
        assertFalse(turn("horn-drill", GASTLY).theirs.fainted)
        assertFalse(turn("sheer-cold", 131).theirs.fainted)
        assertTrue(turn("fissure", 131).theirs.fainted)
    }

    @Test
    fun `Mold Breaker gets through Sturdy, and Endure and Protect hold on`() {
        val broken = duel(able("mold-breaker", charizard, "fissure"), able("sturdy", RATTATA, "splash"))
        assertTrue(broken.play("fissure", random = Lucky()).theirs.fainted)
        val state = duel(plain(charizard, "fissure"), plain(RATTATA, "endure", "protect"))
        val endured = state.play("fissure", "endure", Lucky())
        assertEquals(1, endured.theirs.hp)
        assertFalse(MessageKey.OHKO in endured.told(foe))
        assertEquals(endured.theirs.stats.hp, state.play("fissure", "protect", Lucky()).theirs.hp)
    }

    @Test
    fun `Destiny Bond answers a one-hit knockout`() {
        val state = duel(plain(charizard, "fissure"), plain(RATTATA, "splash")).withRival { it.copy(bonded = true) }
        assertTrue(state.play("fissure", random = Lucky()).mine.fainted)
    }

    // The rival

    private fun thinker(vararg moves: String, difficulty: Difficulty = Difficulty.HARD, bench: Int = 1) = teams(
        listOf(plain(GEODUDE, "tackle"), plain(RATTATA, "tackle")),
        List(1 + bench) { plain(SNORLAX, *moves) },
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    @Test
    fun `the rivals of the story use the knockouts, but not when they cannot work`() {
        val state = thinker("fissure", "splash", difficulty = Difficulty.NORMAL)
        assertEquals(Action.UseMove("fissure"), BattleAi.action(state, Unlucky()))
        val higher = state.withPlayer { it.atLevel(60) }
        val sturdy = state.withPlayer { it.copy(abilityOverride = "sturdy") }
            .read().let { it.copy(rules = it.rules.copy(difficulty = Difficulty.HARD)) }
        for (one in listOf(higher, sturdy)) repeat(20) {
            assertEquals(Action.UseMove("splash"), BattleAi.action(one, kotlin.random.Random(it)))
        }
    }

    @Test
    fun `it counts on what these moves really do`() {
        assertEquals(Action.UseMove("low-kick"), BattleAi.action(thinker("low-kick", "pound"), Unlucky()))
        val weak = thinker("reversal", "pound").withRival { it.copy(hp = 1) }
        assertEquals(Action.UseMove("reversal"), BattleAi.action(weak, Unlucky()))
        repeat(20) { seed ->
            val random = kotlin.random.Random(seed)
            assertEquals(Action.UseMove("pound"), BattleAi.action(thinker("spit-up", "pound", difficulty = Difficulty.EASY), random))
            assertEquals(Action.UseMove("pound"), BattleAi.action(thinker("mirror-coat", "pound", difficulty = Difficulty.EASY), random))
            assertEquals(Action.UseMove("pound"), BattleAi.action(thinker("endeavor", "pound", difficulty = Difficulty.EASY), random))
        }
    }

    @Test
    fun `it answers with Counter those that hit it, and never gambits its last one`() {
        val hit = thinker("counter", "pound").withPlayer { it.copy(lastUsed = "tackle") }
        assertEquals(Action.UseMove("counter"), BattleAi.action(hit, Lucky()))
        assertEquals(Action.UseMove("pound"), BattleAi.action(hit.withPlayer { it.copy(lastUsed = "splash") }, Lucky()))
        val alone = thinker("final-gambit", "pound", bench = 0).withPlayer { it.copy(hp = 1) }
        assertEquals(Action.UseMove("pound"), BattleAi.action(alone, Lucky()))
        val gambler = thinker("final-gambit", "splash").withPlayer { it.copy(hp = 1) }
        assertEquals(Action.UseMove("final-gambit"), BattleAi.action(gambler, Lucky()))
        assertEquals(
            Action.UseMove("pound"),
            BattleAi.action(thinker("final-gambit", "pound").withPlayer { it.copy(hp = 1) }, Lucky()),
        )
    }
}
