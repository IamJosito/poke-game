package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.battle.BattleEvent.TerrainChanged
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val HP = 2000
private const val GENGAR = 94
private const val MAGNEMITE = 81
private const val CLEFABLE = 36
private const val JOLTEON = 135

/** The moves that ignore or break something, those the rain helps and those that leave something where they hit */
class LastingEffectsTest : DuelTest() {
    /** Charizard, which is faster and does not miss, against a Snorlax, both with plenty of HP */
    private fun arena(move: String, reply: String = "splash", user: Int = charizard, target: Int = SNORLAX): BattleState =
        duel(plain(user, move, "splash", "tackle"), plain(target, reply, "splash", "tackle")).lasting()

    private fun BattleState.lasting(): BattleState {
        fun Combatant.tough() = copy(stats = stats.copy(hp = HP), hp = HP)
        return withPlayer { it.tough().copy(lockTurns = 2) }.withRival { it.tough() }
    }

    private fun BattleState.reloaded(): BattleState = Json.decodeFromString(Json.encodeToString(this))
    private fun BattleState.of(ability: String) = withRival { it.copy(abilityOverride = ability) }
    private fun BattleState.late() = withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }

    /** With somebody else on each side */
    private fun BattleState.accompanied() = copy(
        player = player.copy(members = player.members + combatant(plain(RATTATA, "splash"))),
        rival = rival.copy(members = rival.members + combatant(plain(RATTATA, "splash"))),
    )

    private fun TurnResult.hits(side: SideId = foe) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.map { it.amount }

    private fun BattleState.dealt(move: String) = play(move).hits().single()

    /** That Sheer Force, Shield Dust and Covert Cloak keep [move] from leaving what [left] sees */
    private fun checkAdditional(move: String, state: BattleState = arena(move), left: (TurnResult) -> Boolean) {
        assertTrue(left(state.play(move)), move)
        assertFalse(left(state.withPlayer { it.copy(abilityOverride = "sheer-force") }.play(move)), "$move with Sheer Force")
        assertFalse(left(state.of("shield-dust").play(move)), "$move on Shield Dust")
        assertFalse(left(state.withRival { it.copy(heldItem = "covert-cloak") }.play(move)), "$move on Covert Cloak")
    }

    // What they ignore

    @Test
    fun `some do not look at the defenses nor the evasion of the target`() {
        for (move in UNMINDFUL) {
            val state = arena(move)
            val usual = state.dealt(move)
            assertEquals(usual, state.withRival { it.copy(stages = mapOf(Stat.DEFENSE to 6, Stat.SPECIAL_DEFENSE to 6)) }.dealt(move), move)
            // Neither when it is worse for the target
            assertEquals(usual, state.withRival { it.copy(stages = mapOf(Stat.DEFENSE to -6, Stat.SPECIAL_DEFENSE to -6)) }.dealt(move), move)
            val elusive = state.rival.current.copy(stages = mapOf(Stat.EVASION to 6))
            val user = state.player.current.copy(lockTurns = 0)
            assertEquals(100, hitChance(Pokedex.move(move), user, elusive), move)
            // Their own stages count as ever
            val attack = if (Pokedex.move(move).damageClass == "physical") Stat.ATTACK else Stat.SPECIAL_ATTACK
            assertTrue(state.withPlayer { it.copy(stages = mapOf(attack to 6)) }.dealt(move) > 3 * usual, move)
        }
        assertTrue(hitChance(Pokedex.move("tackle"), arena("tackle").player.current.copy(lockTurns = 0), arena("tackle").rival.current.copy(stages = mapOf(Stat.EVASION to 6)))!! < 50)
    }

    @Test
    fun `Nihil Light also hits the Fairy types`() {
        val state = arena("nihil-light", target = CLEFABLE)
        assertEquals(1.0, multiplierOf(Pokedex.move("nihil-light"), state.player.current, state.rival.current))
        assertEquals(0.0, multiplierOf(Pokedex.move("dragon-pulse"), state.player.current, state.rival.current))
        assertEquals(1, state.play("nihil-light").hits().size)
    }

    @Test
    fun `Moongeist Beam and Sunsteel Strike go through the abilities, as a Mold Breaker`() {
        for (move in listOf("moongeist-beam", "sunsteel-strike")) {
            // Its target loses no more than without any ability
            val state = arena(move, target = CLEFABLE)
            assertEquals(state.dealt(move), state.of("multiscale").dealt(move), move)
            assertTrue(state.of("multiscale").play(move).theirs.volatiles.none { it.passing })
        }
        val other = arena("tackle")
        assertTrue(other.of("multiscale").dealt("tackle") < other.dealt("tackle"))
    }

    @Test
    fun `some go through Protect, and those of hyperspace break it`() {
        for (move in listOf("hyper-drill", "mighty-cleave", "hyperspace-hole")) {
            val turn = arena(move, "protect").play(move, "protect")
            assertEquals(1, turn.hits().size, move)
            assertEquals(move in HYPERSPACE, MessageKey.GUARD_BROKEN in turn.told(foe), move)
        }
        assertEquals(emptyList(), arena("chip-away", "protect").play("chip-away", "protect").hits())
        assertFalse(MessageKey.GUARD_BROKEN in arena("hyperspace-hole").play("hyperspace-hole").told(foe))
    }

    @Test
    fun `Hyperspace Fury is only for Hoopa Unbound, and lowers its Defense`() {
        assertTrue(arena("hyperspace-fury").play("hyperspace-fury").failed())
        val hoopa = arena("hyperspace-fury").player.current.let { it.copy(pokemon = it.pokemon.copy(pokemonId = 10086)) }
        assertFalse(forbidden(Pokedex.move("hyperspace-fury"), hoopa))
        assertTrue(forbidden(Pokedex.move("hyperspace-fury"), hoopa.copy(pokemon = hoopa.pokemon.copy(pokemonId = 720))))
        assertEquals("damage-raise" to -1, Pokedex.move("hyperspace-fury").effect.run { category to statChanges.single().change })
    }

    @Test
    fun `Thousand Arrows reaches those in the air and brings them down`() {
        val arrows = Pokedex.move("thousand-arrows")
        fun check(state: BattleState, multiplier: Double, falls: Boolean, name: String) {
            assertEquals(multiplier, multiplierOf(arrows, state.player.current, state.rival.current), name)
            val turn = state.play("thousand-arrows")
            assertEquals(1, turn.hits().size, name)
            assertEquals(falls, MessageKey.GROUNDED in turn.told(foe), name)
            assertEquals(falls, Volatile.GROUNDED in turn.theirs.volatiles, name)
        }
        // Weak to the ground if it were not in the air, it takes them as any other
        check(arena("thousand-arrows", target = charizard), 1.0, true, "flying")
        check(arena("thousand-arrows", target = charizard).withRival { it.copy(volatiles = setOf(Volatile.GROUNDED)) }.let { it.copy(rival = it.rival) }, 2.0, true, "grounded")
        check(arena("thousand-arrows", target = GENGAR).of("levitate"), 2.0, true, "levitate")
        check(arena("thousand-arrows").withRival { it.copy(levitating = 3) }, 1.0, true, "magnet rise")
        check(arena("thousand-arrows"), 1.0, false, "on the ground")
        // Any other one still does nothing
        assertEquals(0.0, multiplierOf(Pokedex.move("earthquake"), arena("splash").player.current, arena("splash", target = charizard).rival.current))
    }

    @Test
    fun `Core Enforcer takes the ability away from who has already moved`() {
        val state = arena("core-enforcer").of("inner-focus")
        assertFalse(state.play("core-enforcer").theirs.abilityGone)
        val late = state.late().play("core-enforcer")
        assertTrue(late.theirs.abilityGone)
        assertTrue(MessageKey.ABILITY_GONE in late.told(foe))
        assertFalse(state.late().withRival { it.copy(heldItem = "ability-shield") }.play("core-enforcer").theirs.abilityGone)
        // One that has just come out keeps it
        val team = state.accompanied()
        assertFalse(BattleEngine.playTurn(team, Action.UseMove("core-enforcer"), Action.Switch(1), Unlucky()).theirs.abilityGone)
    }

    @Test
    fun `Psychic Fangs takes the screens down before it hits`() {
        val walls = mapOf(foe to SideState(mapOf(Barrier.REFLECT to 5, Barrier.LIGHT_SCREEN to 5)))
        val state = arena("psychic-fangs")
        val turn = state.copy(sides = walls).play("psychic-fangs")
        assertEquals(listOf(BarrierPhase.BROKEN, BarrierPhase.BROKEN), turn.all<BarrierChanged>().map { it.phase })
        assertEquals(state.dealt("psychic-fangs"), turn.hits().single())
    }

    // The storms

    @Test
    fun `the storms do not miss in the rain, and the sun is all the same to them`() {
        val expected = mapOf("bleakwind-storm" to null, "sandsear-storm" to Status.BURN, "wildbolt-storm" to Status.PARALYSIS)
        for ((move, status) in expected) {
            val state = arena(move)
            val user = state.player.current.copy(lockTurns = 0)
            fun odds(weather: Weather?) = hitChance(Pokedex.move(move), user, state.rival.current, Conditions(weather))
            assertEquals(listOf(80, null, null, 80), listOf(null, Weather.RAIN, Weather.HEAVY_RAIN, Weather.SUN).map(::odds), move)
            // What comes with them
            val chance = if (status == null) 30 else 20
            val lucky = state.play(move, random = Always(chance - 1))
            assertEquals(status, lucky.theirs.status, move)
            assertEquals(if (status == null) -1 else null, lucky.theirs.stages[Stat.SPEED], move)
            val unlucky = state.play(move, random = Always(chance))
            assertNull(unlucky.theirs.status, move)
            assertEquals(emptyMap(), unlucky.theirs.stages, move)
        }
    }

    // After the stats have been raised

    @Test
    fun `Alluring Voice and Burning Jealousy only affect those raised in the turn`() {
        for ((move, status) in mapOf("alluring-voice" to Status.CONFUSION, "burning-jealousy" to Status.BURN)) {
            // It has already raised its Attack when it is hit
            val late = arena(move, "swords-dance").late()
            fun given(turn: TurnResult) = turn.all<StatusApplied>().map { it.side to it.status }
            assertEquals(listOf(foe to status), given(late.play(move, "swords-dance")), move)
            assertEquals(emptyList(), given(late.play(move)), move)
            assertEquals(emptyList(), given(late.withPlayer { it.copy(abilityOverride = "sheer-force") }.play(move, "swords-dance")), move)
            // What it raised the turn before does not count
            val before = late.play("splash", "swords-dance").state.withPlayer { it.copy(lockTurns = 2) }.reloaded()
            assertEquals(emptyList(), given(before.play(move)), move)
        }
    }

    // Nobody leaves

    @Test
    fun `Anchor Shot, Spirit Shackle and Thousand Waves keep their target from leaving`() {
        for (move in listOf("anchor-shot", "spirit-shackle", "thousand-waves")) {
            // Snorlax is immune to Ghost
            val state = arena(move, target = SQUIRTLE).accompanied()
            val turn = state.play(move)
            assertTrue(turn.state.reloaded().trapped(foe), move)
            assertTrue(MessageKey.CANNOT_LEAVE in turn.told(foe), move)
            assertFalse(turn.state.trapped(me), move)
            // Until who did it leaves
            val free = BattleEngine.playTurn(turn.state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
            assertFalse(free.state.trapped(foe), move)
            assertFalse(arena(move, target = GENGAR).accompanied().play(move).state.trapped(foe), move)
        }
        for (move in listOf("anchor-shot", "spirit-shackle")) {
            checkAdditional(move, arena(move, target = SQUIRTLE)) { it.theirs.held }
        }
        assertTrue(arena("thousand-waves").of("shield-dust").play("thousand-waves").theirs.held)
    }

    @Test
    fun `Jaw Lock keeps both, unless one of them cannot be kept`() {
        val state = arena("jaw-lock").accompanied()
        val turn = state.play("jaw-lock")
        assertTrue(turn.state.trapped(me) && turn.state.trapped(foe))
        assertTrue(MessageKey.NEITHER_LEAVES in turn.told(me))
        val ghost = arena("jaw-lock", target = GENGAR).accompanied().play("jaw-lock")
        assertFalse(ghost.state.trapped(me) || ghost.state.trapped(foe))
        // When one of them falls the other one is free
        val fallen = state.withRival { it.copy(hp = 1) }.play("jaw-lock")
        assertFalse(fallen.state.trapped(me))
    }

    // On the field

    @Test
    fun `Baddy Bad and Glitzy Glow raise a barrier for their user`() {
        for ((move, barrier) in mapOf("baddy-bad" to Barrier.REFLECT, "glitzy-glow" to Barrier.LIGHT_SCREEN)) {
            val turn = arena(move).play(move)
            assertEquals(setOf(barrier), turn.state.side(me).barriers.keys, move)
            // Once it is there it goes on as it was
            val again = turn.state.withPlayer { it.copy(lockTurns = 2) }.play(move)
            assertEquals(turn.state.side(me).barriers.getValue(barrier) - 1, again.state.side(me).barriers[barrier], move)
            assertFalse(again.failed())
        }
    }

    @Test
    fun `Ceaseless Edge and Stone Axe leave hazards where they hit`() {
        val edge = arena("ceaseless-edge").play("ceaseless-edge")
        assertEquals(mapOf(Hazard.SPIKES to 1), edge.state.side(foe).hazards)
        val again = edge.state.withPlayer { it.copy(lockTurns = 2) }.reloaded().play("ceaseless-edge")
        assertEquals(mapOf(Hazard.SPIKES to 2), again.state.side(foe).hazards)
        val axe = arena("stone-axe").of("shield-dust").play("stone-axe")
        assertEquals(mapOf(Hazard.STEALTH_ROCK to 1), axe.state.side(foe).hazards)
        val twice = axe.state.withPlayer { it.copy(lockTurns = 2) }.play("stone-axe")
        assertEquals(emptyList(), twice.all<HazardChanged>())
        assertFalse(twice.failed())
        val sheer = arena("stone-axe").withPlayer { it.copy(abilityOverride = "sheer-force") }.play("stone-axe")
        assertEquals(emptyMap(), sheer.state.side(foe).hazards)
        assertTrue(sheer.hits().single() > axe.hits().single())
        // Missing leaves nothing, and neither does winning
        val missed = arena("stone-axe").withPlayer { it.copy(lockTurns = 0) }.play("stone-axe")
        assertEquals(emptyMap(), missed.state.side(foe).hazards)
        assertEquals(emptyList(), arena("stone-axe").withRival { it.copy(hp = 1) }.play("stone-axe").all<HazardChanged>())
    }

    @Test
    fun `Ice Spinner and Steel Roller take the terrain away, which the second one needs`() {
        for (move in listOf("ice-spinner", "steel-roller")) {
            val turn = arena(move).copy(terrain = TerrainState(Terrain.MISTY, 3)).play(move)
            assertEquals(1, turn.hits().size, move)
            assertNull(turn.state.terrain, move)
            assertEquals(listOf(FieldPhase.END), turn.all<TerrainChanged>().map { it.phase }, move)
        }
        assertEquals(1, arena("ice-spinner").play("ice-spinner").hits().size)
        val without = arena("steel-roller").play("steel-roller")
        assertTrue(without.failed())
        assertEquals(emptyList(), without.hits())
    }

    @Test
    fun `Plasma Fists makes Electric the Normal moves of the rest of the turn`() {
        val state = arena("plasma-fists", "tackle").withPlayer { it.copy(abilityOverride = "volt-absorb", hp = HP / 2) }
        val turn = state.play("plasma-fists", "tackle")
        assertTrue(MessageKey.ION_DELUGE in turn.told(me))
        assertEquals(emptyList(), turn.hits(me))
        assertEquals(1, turn.all<Heal>().size)
        assertFalse(turn.state.ionized)
        // The next turn they are of Normal again
        assertEquals(1, turn.state.play("splash", "tackle").hits(me).size)
        // Before it, they still were
        assertEquals(1, state.late().play("plasma-fists", "tackle").hits(me).size)
        assertEquals(1, arena("plasma-fists", "ember").withPlayer { it.copy(abilityOverride = "volt-absorb") }.play("plasma-fists", "ember").hits(me).size)
    }

    // Statuses

    @Test
    fun `Dire Claw poisons, paralyses or puts to sleep, half of the time`() {
        class Claw(private val chance: Int, private val which: Int) : Random() {
            override fun nextBits(bitCount: Int) = 0
            override fun nextInt(until: Int) = if (until == 100) chance else if (until == 3) which else until - 1
        }
        val state = arena("dire-claw")
        val given = (0..2).map { state.play("dire-claw", random = Claw(49, it)).all<StatusApplied>().single().status }
        assertEquals(listOf(Status.POISON, Status.PARALYSIS, Status.SLEEP), given)
        assertEquals(emptyList(), state.play("dire-claw", random = Claw(50, 0)).all<StatusApplied>())
        assertEquals(1, state.withPlayer { it.copy(abilityOverride = "serene-grace") }.play("dire-claw", random = Claw(99, 0)).all<StatusApplied>().size)
        assertEquals(emptyList(), state.of("shield-dust").play("dire-claw", random = Claw(0, 0)).all<StatusApplied>())
    }

    @Test
    fun `Malignant Chain poisons badly half of the time`() {
        val state = arena("malignant-chain")
        assertEquals(Status.BAD_POISON, state.play("malignant-chain", random = Always(49)).theirs.status)
        assertNull(state.play("malignant-chain", random = Always(50)).theirs.status)
    }

    @Test
    fun `Mortal Spin poisons and gets rid of what holds its user`() {
        val state = arena("mortal-spin").withPlayer { it.copy(trapTurns = 3, seeded = true) }
            .copy(sides = mapOf(me to SideState(hazards = mapOf(Hazard.SPIKES to 2, Hazard.STEALTH_ROCK to 1))))
        val turn = state.play("mortal-spin")
        assertEquals(Status.POISON, turn.theirs.status)
        assertEquals(0, turn.mine.trapTurns)
        assertFalse(turn.mine.seeded)
        assertEquals(emptyMap(), turn.state.side(me).hazards)
        // Unlike Rapid Spin
        assertEquals(emptyMap(), turn.mine.stages)
        val sheer = state.withPlayer { it.copy(abilityOverride = "sheer-force") }.play("mortal-spin")
        assertNull(sheer.theirs.status)
        assertTrue(sheer.mine.seeded)
    }

    @Test
    fun `Sparkling Aria heals the burn of its target and Sparkly Swirl the statuses of the team`() {
        val burnt = arena("sparkling-aria").withRival { it.copy(status = Status.BURN) }
        assertEquals(listOf(foe), burnt.play("sparkling-aria").all<StatusCured>().map { it.side })
        assertEquals(Status.BURN, burnt.of("shield-dust").play("sparkling-aria").theirs.status)
        assertEquals(Status.POISON, arena("sparkling-aria").withRival { it.copy(status = Status.POISON) }.play("sparkling-aria").theirs.status)

        val team = arena("sparkly-swirl").accompanied().withPlayer { it.copy(status = Status.POISON) }
            .let { it.copy(player = it.player.copy(members = it.player.members.mapIndexed { index, one -> if (index == 1) one.copy(status = Status.SLEEP) else one })) }
        val turn = team.play("sparkly-swirl")
        assertEquals(listOf(null, null), turn.state.player.members.map { it.status })
        assertTrue(MessageKey.AROMATHERAPY in turn.told(me))
        assertFalse(MessageKey.AROMATHERAPY in arena("sparkly-swirl").play("sparkly-swirl").told(me))
    }

    // Its user

    @Test
    fun `Double Shock spends the electricity of its user, which it needs`() {
        val state = arena("double-shock", user = JOLTEON)
        val turn = state.play("double-shock")
        assertEquals(1, turn.hits().size)
        assertEquals(listOf(NO_TYPE), turn.mine.types)
        assertTrue(MessageKey.ELECTRICITY_SPENT in turn.told(me))
        assertTrue(turn.state.play("double-shock").failed())
        assertTrue(arena("double-shock").play("double-shock").failed())
        assertEquals(listOf("electric"), turn.mine.recalled().types)
    }

    @Test
    fun `after a Glaive Rush everything hits its user, and twice as hard, until it acts again`() {
        val state = arena("glaive-rush", "tackle").withPlayer { it.copy(stages = mapOf(Stat.EVASION to 6)) }
        val usual = arena("splash", "tackle").play("splash", "tackle").hits(me).single()
        val turn = state.play("glaive-rush", "tackle")
        // Twice what is dealt before it is at least 1
        assertTrue(turn.hits(me).single() in 2 * usual - 1..2 * usual + 1)
        assertTrue(Lasting.GLAIVE_RUSH in turn.state.reloaded().player.current.lasting)
        // It acts before the next one
        val next = turn.state.withPlayer { it.copy(stages = emptyMap()) }.play("splash", "tackle")
        assertEquals(usual, next.hits(me).single())
        assertFalse(Lasting.GLAIVE_RUSH in next.mine.lasting)
        // It has to hit
        val shielded = arena("glaive-rush", "protect").play("glaive-rush", "protect")
        assertFalse(Lasting.GLAIVE_RUSH in shielded.mine.lasting)
    }

    @Test
    fun `Scale Shot hits several times and then changes the stats of its user once`() {
        for ((roll, hits) in mapOf(34 to 2, 69 to 3, 84 to 4, 99 to 5)) {
            val turn = arena("scale-shot").play("scale-shot", random = Always(roll))
            assertEquals(hits, turn.hits().size)
            assertEquals(mapOf(Stat.DEFENSE to -1, Stat.SPEED to 1), turn.mine.stages)
            assertEquals(2, turn.all<StatChanged>().size)
        }
    }

    @Test
    fun `Order Up only hits`() {
        val turn = arena("order-up").play("order-up")
        assertEquals(1, turn.hits().size)
        assertEquals(emptyMap(), turn.mine.stages)
    }

    // Stats

    @Test
    fun `Spectral Thief takes what its target has raised before hitting`() {
        val state = arena("spectral-thief", target = SQUIRTLE)
        val raised = state.withRival { it.copy(stages = mapOf(Stat.ATTACK to 2, Stat.DEFENSE to 6, Stat.SPEED to -1)) }
        val turn = raised.play("spectral-thief")
        assertEquals(mapOf(Stat.SPEED to -1), turn.theirs.stages)
        assertEquals(mapOf(Stat.ATTACK to 2, Stat.DEFENSE to 6), turn.mine.stages)
        assertEquals(state.withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 2)) }.dealt("spectral-thief"), turn.hits().single())
        assertTrue(MessageKey.STATS_STOLEN in turn.told(me))
        assertFalse(MessageKey.STATS_STOLEN in state.play("spectral-thief").told(me))
        // Nothing can be stolen from who it does not reach
        val immune = arena("spectral-thief").withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) }.play("spectral-thief")
        assertEquals(mapOf(Stat.ATTACK to 2), immune.theirs.stages)
    }

    @Test
    fun `Freezy Frost leaves the stats of both as they were`() {
        val state = arena("freezy-frost").withRival { it.copy(stages = mapOf(Stat.ATTACK to 2)) }
            .withPlayer { it.copy(stages = mapOf(Stat.SPEED to -1)) }
        val turn = state.play("freezy-frost")
        assertEquals(emptyMap(), turn.theirs.stages)
        assertEquals(emptyMap(), turn.mine.stages)
        assertTrue(turn.all<Message>().any { it.key == MessageKey.ALL_STATS_CLEARED })
    }

    // What stays on the target

    @Test
    fun `Eerie Spell takes 3 PP from the last move of its target`() {
        val state = arena("eerie-spell").withRival { it.copy(lastMove = "tackle") }
        val turn = state.play("eerie-spell")
        val full = Pokedex.move("tackle").pp
        assertEquals(full - 3, turn.theirs.moves.single { it.id == "tackle" }.pp)
        assertEquals(3, turn.all<Message>().single { it.key == MessageKey.SPITED }.amount)
        assertEquals(emptyList(), arena("eerie-spell").play("eerie-spell").all<Message>().filter { it.key == MessageKey.SPITED })
        checkAdditional("eerie-spell", state) { it.told(foe).contains(MessageKey.SPITED) }
    }

    @Test
    fun `Salt Cure takes an eighth of the HP each turn, or a quarter from Water and Steel`() {
        for ((target, part) in mapOf(SNORLAX to 8, SQUIRTLE to 4, MAGNEMITE to 4)) {
            val turn = arena("salt-cure", target = target).play("salt-cure")
            assertEquals(listOf(HP / part), turn.lostTo(DamageSource.SALT_CURE).map { it.amount }, "$target")
            val next = turn.state.reloaded().play("splash")
            assertEquals(listOf(HP / part), next.lostTo(DamageSource.SALT_CURE).map { it.amount }, "$target")
            // It is already in salt
            assertFalse(MessageKey.SALTED in turn.state.withPlayer { it.copy(lockTurns = 2) }.play("salt-cure").told(foe))
            assertFalse(turn.theirs.recalled().salted)
        }
        checkAdditional("salt-cure") { it.theirs.salted }
        assertEquals(emptyList(), arena("salt-cure").of("magic-guard").play("salt-cure").lostTo(DamageSource.SALT_CURE))
        // It may be what ends the battle
        val last = arena("splash").withRival { it.copy(salted = true, hp = 1) }.play("splash")
        assertEquals(Outcome.WON, last.state.outcome)
    }

    @Test
    fun `Sappy Seed leaves seeds on those that are not of Grass`() {
        val turn = arena("sappy-seed").withPlayer { it.copy(hp = HP / 2) }.play("sappy-seed")
        assertTrue(turn.theirs.seeded)
        assertEquals(listOf(HP / 8), turn.lostTo(DamageSource.LEECH_SEED).map { it.amount })
        val grass = arena("sappy-seed", target = BULBASAUR).play("sappy-seed")
        assertFalse(grass.theirs.seeded)
        assertFalse(MessageKey.NO_EFFECT in grass.told(foe))
        assertTrue(arena("sappy-seed").of("shield-dust").play("sappy-seed").theirs.seeded)
    }

    @Test
    fun `Syrup Bomb slows its target down for three turns, while its user is there`() {
        var state = arena("syrup-bomb").accompanied()
        val speeds = (1..4).map { turn ->
            state = state.play(if (turn == 1) "syrup-bomb" else "splash").state.reloaded()
            state.rival.current.stage(Stat.SPEED)
        }
        assertEquals(listOf(-1, -2, -3, -3), speeds)
        assertEquals(0, state.rival.current.syrup)

        val left = BattleEngine.playTurn(arena("syrup-bomb").accompanied().play("syrup-bomb").state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(-1, left.theirs.stage(Stat.SPEED))
        assertEquals(0, left.theirs.syrup)
        assertEquals(0, arena("syrup-bomb").of("clear-body").play("syrup-bomb").theirs.stage(Stat.SPEED))
        checkAdditional("syrup-bomb") { it.theirs.syrup > 0 }
    }

    @Test
    fun `Throat Chop keeps its target from using sounds for two turns`() {
        val state = arena("throat-chop", "hyper-voice")
        // Already chosen, it cannot either
        val turn = state.play("throat-chop", "hyper-voice")
        assertEquals(emptyList(), turn.hits(me))
        assertTrue(MessageKey.SILENCE_STOPS in turn.told(foe))
        val after = turn.state.reloaded()
        assertEquals(Block(BlockReason.SILENCED, 1), after.blockOf(foe, "hyper-voice"))
        assertNull(after.blockOf(foe, "tackle"))
        assertNull(after.play("splash", "tackle").state.blockOf(foe, "hyper-voice"))
        checkAdditional("throat-chop") { it.theirs.silenced > 0 }
    }

    @Test
    fun `Psychic Noise keeps its target from recovering HP for two turns`() {
        val state = arena("psychic-noise", "recover").withRival { it.copy(hp = HP / 2, heldItem = "leftovers", aquaRing = true) }
        val turn = state.play("psychic-noise", "recover")
        assertTrue(MessageKey.HEAL_BLOCKED in turn.told(foe))
        assertTrue(MessageKey.HEAL_BLOCK_STOPS in turn.told(foe))
        assertEquals(emptyList(), turn.all<Heal>())
        // Its item does not even go off
        assertEquals(emptyList(), turn.all<BattleEvent.Item>())
        assertEquals(Block(BlockReason.HEALING, 1), turn.state.reloaded().blockOf(foe, "recover"))
        val next = turn.state.play("splash")
        assertEquals(emptyList(), next.all<Heal>())
        assertTrue(MessageKey.HEAL_BLOCK_ENDED in next.told(foe))
        assertEquals(2, next.state.play("splash").all<Heal>().size)
        checkAdditional("psychic-noise") { it.theirs.healBlock > 0 }
        // Neither the moves that take HP
        assertNotNull(turn.state.withRival { it.copy(moves = listOf(BattleMove("giga-drain", 5, 5))) }.blockOf(foe, "giga-drain"))
        // Nor a berry that could do nothing
        val hungry = arena("psychic-noise").withRival { it.copy(hp = HP / 2, heldItem = "sitrus-berry", healBlock = 2) }
        assertEquals("sitrus-berry", hungry.play("splash").theirs.heldItem)
    }

    @Test
    fun `a move that another one calls is stopped as well`() {
        val gagged = duel(plain(charizard, "metronome"), plain(SNORLAX, "splash")).withPlayer { it.copy(silenced = 2, healBlock = 2) }
        for ((move, key) in mapOf("hyper-voice" to MessageKey.SILENCE_STOPS, "recover" to MessageKey.HEAL_BLOCK_STOPS)) {
            val turn = gagged.play("metronome", random = metronome(move))
            assertTrue(Message(key, me, move = move) in turn.events, move)
            assertEquals(emptyList(), turn.hits(), move)
        }
    }

    @Test
    fun `Baton Pass leaves what limits the moves, but neither the salt nor the syrup`() {
        val passer = arena("splash").player.current.copy(salted = true, syrup = 2, silenced = 2, healBlock = 1)
        val next = combatant(plain(RATTATA, "splash")).receiving(passer)
        assertEquals(mapOf<Lasting, Int?>(Lasting.THROAT_CHOP to 2, Lasting.HEAL_BLOCK to 1), next.lasting)
        assertEquals(emptyMap(), passer.recalled().lasting)
    }

    @Test
    fun `everything that is left on a Pokémon is told to the screen, also to the other side`() {
        val state = arena("splash").withPlayer { it.copy(salted = true, syrup = 2) }.withRival { it.copy(silenced = 1) }.reloaded()
        val view = state.copy(rules = BattleRules(OpponentKind.FRIEND)).viewFor(foe)
        assertEquals(listOf(LastingResponse(Lasting.SALT_CURE), LastingResponse(Lasting.SYRUP_BOMB, 2), LastingResponse(Lasting.LOCK_ON)), view.rival.members.single().lasting)
        assertEquals(listOf(LastingResponse(Lasting.THROAT_CHOP, 1)), view.player.members.single().lasting)
    }

    // The rival

    @Test
    fun `the rival prefers to leave something when it costs little, and not twice`() {
        fun chosen(state: BattleState) = (BattleAi.action(state.copy(rules = state.rules.copy(difficulty = Difficulty.HARD)), Unlucky()) as Action.UseMove).move
        /** A move of the same class that is a little stronger for a Pokémon of no type in common */
        fun check(move: String, other: String, worth: (BattleState) -> BattleState, not: (BattleState) -> BattleState) {
            val state = duel(plain(charizard, "splash"), plain(GENGAR, move, other)).lasting().accompanied()
            assertEquals(move, chosen(worth(state)), move)
            assertEquals(other, chosen(not(state)), move)
        }
        fun typed(state: BattleState) = state.withRival { it.copy(typeOverride = listOf("fairy")) }.withPlayer { it.copy(typeOverride = listOf("normal")) }
        check("stone-axe", "slash", { typed(it) }, { typed(it).copy(sides = mapOf(me to SideState(hazards = mapOf(Hazard.STEALTH_ROCK to 1)))) })
        check(
            "throat-chop", "body-slam",
            { typed(it).withPlayer { one -> one.copy(moves = listOf(BattleMove("growl", 9, 9))) } },
            { typed(it) },
        )
        check("salt-cure", "cut", { typed(it) }, { typed(it).withPlayer { one -> one.copy(salted = true) } })
        check(
            "spectral-thief", "take-down",
            { typed(it).withPlayer { one -> one.copy(typeOverride = listOf("fire"), stages = mapOf(Stat.ATTACK to 2)) } },
            { typed(it).withPlayer { one -> one.copy(typeOverride = listOf("fire"), stages = emptyMap()) }.withRival { one -> one.copy(typeOverride = listOf("normal")) } },
        )
    }

    @Test
    fun `each reason to leave something is looked at`() {
        val state = duel(plain(charizard, "growl", "recover"), plain(SNORLAX, "tackle")).lasting().accompanied()
        fun leaves(move: String, state: BattleState) = leavesMore(state, Pokedex.move(move))
        fun player(change: (Combatant) -> Combatant) = state.withPlayer(change)
        val cases = listOf(
            Triple("freezy-frost", player { it.copy(stages = mapOf(Stat.ATTACK to 2)) }, state),
            Triple("sappy-seed", state, player { it.copy(seeded = true) }),
            Triple("sparkly-swirl", state.withRival { it.copy(status = Status.BURN) }, state),
            Triple("syrup-bomb", state, player { it.copy(syrup = 1) }),
            Triple("psychic-noise", state, player { it.copy(healBlock = 1) }),
            Triple("ceaseless-edge", state, state.copy(player = state.player.copy(members = state.player.members.take(1)))),
            Triple("baddy-bad", player { it.copy(lastUsed = "tackle") }, player { it.copy(lastUsed = "ember") }),
            Triple("glitzy-glow", player { it.copy(lastUsed = "ember") }, state),
            Triple("spectral-thief", player { it.copy(stages = mapOf(Stat.ATTACK to 1)) }, state),
        )
        for ((move, yes, no) in cases) {
            assertTrue(leaves(move, yes), move)
            assertFalse(leaves(move, no), move)
        }
        assertFalse(leaves("tackle", state))
    }

    @Test
    fun `none of the 62 is disabled any more`() {
        val block = """
            bide beak-blast blood-moon comeuppance doom-desire first-impression gigaton-hammer glaive-rush grassy-glide me-first
            metal-burst present pursuit shell-trap synchronoise thunderclap upper-hand chip-away core-enforcer darkest-lariat
            hyper-drill hyperspace-fury hyperspace-hole mighty-cleave moongeist-beam nihil-light sacred-sword sunsteel-strike
            thousand-arrows psychic-fangs bleakwind-storm sandsear-storm wildbolt-storm alluring-voice anchor-shot baddy-bad
            burning-jealousy ceaseless-edge dire-claw double-shock eerie-spell freezy-frost glitzy-glow ice-spinner jaw-lock
            malignant-chain mortal-spin order-up plasma-fists psychic-noise salt-cure sappy-seed scale-shot sparkling-aria
            sparkly-swirl spectral-thief spirit-shackle steel-roller stone-axe syrup-bomb thousand-waves throat-chop
        """.split(Regex("\\s+")).filter { it.isNotEmpty() }
        assertEquals(62, block.size)
        assertEquals(emptyList(), block.filter { it in Pokedex.disabledMoves })
    }
}
