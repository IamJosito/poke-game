package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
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

private const val VULPIX = 37
private const val HP = 2000

/** Among 100 it draws [rolls] in turn and then hits, or is unlucky as [last] says; the rest is as with [Unlucky] */
private class Hundreds(private vararg val rolls: Int, private val last: Int = 99) : Random() {
    private var next = 0
    override fun nextBits(bitCount: Int) = 0
    override fun nextInt(until: Int) = if (until == 100) rolls.getOrElse(next++) { last } else until - 1
}

/** The moves of variable power, type, class or hits, and the fixed damage and the families that came with them */
class VariableMovesTest : DuelTest() {
    /** Charizard against a Snorlax with plenty of HP, neither missing: it always goes first unless it is told otherwise */
    private fun arena(move: String, user: Int = charizard, target: Int = SNORLAX, reply: String = "splash"): BattleState =
        duel(plain(user, move), plain(target, reply)).sturdy()

    private fun BattleState.sturdy() = withRival { it.copy(stats = it.stats.copy(hp = HP), hp = HP) }
        .withPlayer { it.copy(stats = it.stats.copy(hp = HP), hp = HP, lockTurns = 2) }

    private fun TurnResult.hits(side: SideId = foe) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.map { it.amount }

    /** What the player does with [move] as things are, and what a hit of [power] and [type] would do */
    private fun BattleState.check(move: String, power: Int, type: String? = null, physical: Boolean? = null, random: Random = Unlucky(), reply: String = "splash") {
        val data = Pokedex.move(move)
        val expected = damage(
            player.current,
            rival.current,
            power,
            type ?: data.type,
            physical ?: (data.damageClass == "physical"),
            conditions = conditions(),
            move = move,
        )
        assertEquals(expected, play(move, reply, random).hits().first(), "$move with $power")
    }

    private fun BattleState.on(terrain: Terrain) = copy(terrain = TerrainState(terrain, 5))
    private fun BattleState.under(weather: Weather) = copy(weather = WeatherState(weather, 5))
    private fun BattleState.player(change: (Combatant) -> Combatant) = withPlayer(change)

    // Power

    @Test
    fun `Avalanche doubles after a hit, and Bolt Beak and Fishious Rend before the other one moves`() {
        // It goes last, so a hit has come first
        val state = arena("avalanche", reply = "tackle")
        val hurt = state.play("avalanche", "tackle").hits().single()
        val calm = state.withRival { it.copy(moves = listOf(BattleMove("splash", 40, 40))) }.play("avalanche").hits().single()
        assertTrue(hurt in 2 * calm - 2..2 * calm)

        for (move in listOf("bolt-beak", "fishious-rend")) {
            arena(move).check(move, 170)
            arena(move).player { it.copy(stats = it.stats.copy(speed = 1)) }.check(move, 85)
            // One that has just come out counts as slower
            val team = teams(listOf(plain(charizard, move)), listOf(plain(GASTLY, "splash"), plain(SNORLAX, "splash"))).sturdy()
            val turn = BattleEngine.playTurn(team, Action.UseMove(move), Action.Switch(1), Unlucky())
            val out = team.copy(rival = team.rival.copy(active = 1))
            assertEquals(damage(out.player.current, out.rival.current, 170, Pokedex.move(move).type, true), turn.hits().single())
        }
    }

    @Test
    fun `the status of the target doubles some, and it heals with the slaps`() {
        fun with(move: String, status: Status?) = arena(move).withRival { it.copy(status = status, statusTurns = 3) }
        with("barb-barrage", null).check("barb-barrage", 60)
        with("barb-barrage", Status.BURN).check("barb-barrage", 60)
        with("barb-barrage", Status.POISON).check("barb-barrage", 120)
        with("barb-barrage", Status.BAD_POISON).check("barb-barrage", 120)
        with("infernal-parade", null).run { copy(rival = arena("ember", target = VULPIX).rival) }.check("infernal-parade", 60)
        arena("infernal-parade", target = VULPIX).withRival { it.copy(status = Status.PARALYSIS) }.check("infernal-parade", 120)
        for ((move, status) in mapOf("smelling-salts" to Status.PARALYSIS, "wake-up-slap" to Status.SLEEP)) {
            with(move, null).check(move, 70)
            with(move, Status.BURN).check(move, 70)
            with(move, status).check(move, 140)
            assertNull(with(move, status).play(move).theirs.status)
            assertEquals(Status.BURN, with(move, Status.BURN).play(move).theirs.status)
        }
        assertEquals(listOf(foe to Status.POISON), arena("barb-barrage").play("barb-barrage", random = Always(49)).all<StatusApplied>().map { it.side to it.status })
        assertEquals(emptyList(), arena("barb-barrage").play("barb-barrage", random = Always(50)).all<StatusApplied>())
    }

    @Test
    fun `Facade doubles with a status and does not mind the burn`() {
        val state = arena("facade")
        val usual = damage(state.player.current, state.rival.current, 140, "normal", true)
        for (status in listOf(Status.BURN, Status.POISON, Status.PARALYSIS)) {
            assertEquals(usual, state.player { it.copy(status = status, stats = it.stats.copy(speed = 500)) }.play("facade").hits().single(), "$status")
        }
        state.check("facade", 70)
    }

    @Test
    fun `Beat Up hits once by each one of the team in good health, with the Attack of its species`() {
        val team = teams(
            listOf(plain(charizard, "beat-up"), plain(PIKACHU, "splash"), plain(GEODUDE, "splash"), plain(RATTATA, "splash")),
            listOf(plain(SNORLAX, "splash")),
        ).sturdy()
        fun BattleState.expected(vararg ids: Int) = ids.map {
            damage(player.current, rival.current, 5 + Pokedex.species(it).baseStats.attack / 10, "dark", true)
        }
        assertEquals(team.expected(charizard, PIKACHU, GEODUDE, RATTATA), team.play("beat-up").hits())
        fun BattleState.member(index: Int, change: (Combatant) -> Combatant) =
            copy(player = player.copy(members = player.members.mapIndexed { i, one -> if (i == index) change(one) else one }))
        val worn = team.member(1) { it.copy(hp = 0) }.member(2) { it.copy(status = Status.BURN) }
        assertEquals(worn.expected(charizard, RATTATA), worn.play("beat-up").hits())
        // Whoever uses it always counts
        val poisoned = worn.member(0) { it.copy(status = Status.POISON, ability = "skill-link") }
        assertEquals(worn.expected(charizard, RATTATA), poisoned.play("beat-up").hits())
    }

    private fun Combatant.copy(status: Status, ability: String) = copy(status = status, abilityOverride = ability)

    @Test
    fun `Body Press hits with the Defense and Foul Play with the Attack of the target`() {
        val press = arena("body-press")
        fun BattleState.dealt(move: String) = play(move).hits().single()
        val usual = press.dealt("body-press")
        assertEquals(usual, press.player { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.dealt("body-press"))
        assertTrue(press.player { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.dealt("body-press") > 3 * usual)
        assertEquals(usual, press.player { it.copy(stats = it.stats.copy(attack = 1)) }.dealt("body-press"))
        assertTrue(press.player { it.copy(status = Status.BURN) }.dealt("body-press") < usual)

        val foul = arena("foul-play")
        val own = foul.dealt("foul-play")
        assertEquals(own, foul.player { it.copy(stats = it.stats.copy(attack = 1), stages = mapOf(Stat.ATTACK to 6)) }.dealt("foul-play"))
        assertTrue(foul.withRival { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.dealt("foul-play") > 3 * own)
        // Unaware forgets what the other one has raised, not its own
        val unaware = foul.withRival { it.copy(abilityOverride = "unaware", stages = mapOf(Stat.ATTACK to 6)) }
        assertTrue(unaware.dealt("foul-play") > 3 * own)
        assertEquals(usual, press.withRival { it.copy(abilityOverride = "unaware") }.player { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.dealt("body-press"))
    }

    @Test
    fun `Collision Course and Electro Drift gain a third more when they are super effective`() {
        arena("collision-course").check("collision-course", 133)
        arena("collision-course", target = VULPIX).check("collision-course", 100)
        arena("electro-drift", target = SQUIRTLE).check("electro-drift", 133)
        arena("electro-drift").check("electro-drift", 100)
    }

    @Test
    fun `the HP left make some stronger`() {
        for ((move, most) in mapOf("crush-grip" to 120, "wring-out" to 120, "hard-press" to 100)) {
            arena(move).check(move, most)
            arena(move).withRival { it.copy(hp = HP / 2) }.check(move, most / 2)
            assertEquals(1, powerByNeed(Pokedex.move(move), arena(move).player.current, arena(move).rival.current.copy(hp = 1)))
        }
        for (move in listOf("dragon-energy", "eruption", "water-spout")) {
            arena(move).check(move, 150)
            arena(move).player { it.copy(hp = HP / 2) }.check(move, 75)
            arena(move).player { it.copy(hp = 1) }.check(move, 1)
        }
    }

    @Test
    fun `the terrain and Gravity help some, for those on the ground`() {
        val strong = mapOf(
            Triple("expanding-force", Terrain.PSYCHIC, 80) to 120,
            Triple("psyblade", Terrain.ELECTRIC, 80) to 120,
            Triple("misty-explosion", Terrain.MISTY, 100) to 150,
            Triple("rising-voltage", Terrain.ELECTRIC, 70) to 140,
        )
        for ((case, power) in strong) {
            val (move, terrain, usual) = case
            arena(move, user = VULPIX).check(move, usual)
            arena(move, user = VULPIX).on(Terrain.GRASSY).check(move, usual)
            arena(move, user = VULPIX).on(terrain).check(move, power)
        }
        // Charizard flies: Expanding Force and Misty Explosion look at who uses them, and Rising Voltage at its target
        arena("expanding-force").on(Terrain.PSYCHIC).check("expanding-force", 80)
        arena("misty-explosion").on(Terrain.MISTY).check("misty-explosion", 100)
        arena("rising-voltage", user = VULPIX, target = charizard).on(Terrain.ELECTRIC).check("rising-voltage", 70)
        arena("psyblade").on(Terrain.ELECTRIC).check("psyblade", 120)
        arena("grav-apple").check("grav-apple", 80)
        arena("grav-apple").copy(rooms = mapOf(Room.GRAVITY to 3))
            .player { it.copy(volatiles = setOf(Volatile.HEAVY)) }.check("grav-apple", 120)
    }

    @Test
    fun `Wide Guard only stops Expanding Force over Psychic Terrain`() {
        val state = arena("expanding-force", user = VULPIX, reply = "wide-guard").withPlayer { it.copy(lockTurns = 0) }
        assertEquals(1, state.play("expanding-force", "wide-guard").hits().size)
        assertEquals(0, state.on(Terrain.PSYCHIC).play("expanding-force", "wide-guard").hits().size)
    }

    @Test
    fun `Fickle Beam goes all out 3 times out of 10`() {
        val state = arena("fickle-beam")
        state.check("fickle-beam", 80, random = Hundreds(30))
        state.check("fickle-beam", 160, random = Hundreds(29))
        assertTrue(MessageKey.ALL_OUT in state.play("fickle-beam", random = Hundreds(29)).told(me))
        assertFalse(MessageKey.ALL_OUT in state.play("fickle-beam", random = Hundreds(30)).told(me))
    }

    @Test
    fun `those of friendship always hit with 102`() {
        for (move in listOf("return", "frustration", "pika-papow", "veevee-volley")) arena(move).check(move, 102)
    }

    @Test
    fun `each fusion is twice as strong right after the other one`() {
        for ((move, before) in listOf("fusion-bolt" to "fusion-flare", "fusion-flare" to "fusion-bolt")) {
            val slow = arena(move, reply = before).withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
            slow.check(move, 200, reply = before)
            slow.withRival { it.copy(moves = listOf(BattleMove(move, 5, 5))) }.check(move, 100, reply = move)
            // The one of the turn before does not count, nor one that fails
            slow.copy(fused = Fused(before, slow.turn)).withRival { it.copy(moves = listOf(BattleMove("splash", 5, 5))) }.check(move, 100)
            arena(move, reply = before).check(move, 100, reply = before)
        }
    }

    @Test
    fun `Grass Knot and Heat Crash go by the weight, with a Float Stone too`() {
        fun power(move: String, user: Int, target: Combatant) = variedPower(Pokedex.move(move), combatant(plain(user, "tackle")), target, 1, 1)
        val heavy = combatant(plain(SNORLAX, "tackle"))
        assertEquals(120, power("grass-knot", RATTATA, heavy))
        assertEquals(20, power("grass-knot", RATTATA, combatant(plain(RATTATA, "tackle"))))
        assertEquals(60, power("grass-knot", RATTATA, combatant(plain(charizard, "tackle").copy(heldItem = "float-stone"))))
        assertEquals(120, power("heat-crash", SNORLAX, combatant(plain(RATTATA, "tackle"))))
        assertEquals(40, power("heat-crash", RATTATA, heavy))
        arena("grass-knot").check("grass-knot", 120)
    }

    @Test
    fun `Last Respects counts the fallen of the team`() {
        val team = teams(List(4) { plain(charizard, "last-respects") }, listOf(plain(VULPIX, "splash"))).sturdy()
        fun fallen(count: Int) = team.copy(player = team.player.copy(members = team.player.members.mapIndexed { i, one -> if (i in 1..count) one.copy(hp = 0) else one }))
        fallen(0).check("last-respects", 50)
        fallen(1).check("last-respects", 100)
        fallen(3).check("last-respects", 200)
    }

    @Test
    fun `Lash Out doubles only in the turn some of its stats have been lowered`() {
        val state = arena("lash-out", reply = "screech").withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
        fun BattleState.usual(reply: String) = play("lash-out", reply, Hundreds(0))
        val lowered = state.usual("screech")
        state.check("lash-out", 150, random = Hundreds(0), reply = "screech")
        assertTrue(Volatile.LOWERED in lowered.mine.volatiles)
        lowered.state.withRival { it.copy(moves = listOf(BattleMove("splash", 5, 5))) }.check("lash-out", 75)
    }

    @Test
    fun `Magnitude tells how strong it is, and reaches those underground with twice its power`() {
        val rolls = listOf(0 to (4 to 10), 4 to (4 to 10), 5 to (5 to 30), 14 to (5 to 30), 34 to (6 to 50), 64 to (7 to 70), 84 to (8 to 90), 94 to (9 to 110), 95 to (10 to 150))
        for ((roll, told) in rolls) {
            val (number, power) = told
            arena("magnitude").check("magnitude", power, random = Hundreds(roll))
            val turn = arena("magnitude").play("magnitude", random = Hundreds(roll))
            assertEquals(listOf(number), turn.all<Message>().filter { it.key == MessageKey.MAGNITUDE }.map { it.amount })
        }
        val hidden = arena("magnitude", reply = "dig").withRival { it.copy(lock = Lock(LockKind.CHARGE, "dig")) }
        hidden.withPlayer { it.copy(lockTurns = 0) }.check("magnitude", 140, random = Hundreds(0, 40), reply = "dig")
        assertEquals(71, powerByNeed(Pokedex.move("magnitude"), hidden.player.current, hidden.rival.current))
    }

    @Test
    fun `the raised stats make Power Trip stronger on who uses it and Punishment on its target`() {
        val up = mapOf(Stat.SPEED to 2, Stat.DEFENSE to 1, Stat.ACCURACY to -1)
        arena("power-trip").check("power-trip", 20)
        arena("power-trip").player { it.copy(stages = up) }.check("power-trip", 80)
        arena("punishment").check("punishment", 60)
        arena("punishment").withRival { it.copy(stages = mapOf(Stat.SPEED to 3, Stat.ATTACK to -2)) }.check("punishment", 120)
        arena("punishment").withRival { it.copy(stages = mapOf(Stat.SPEED to 6, Stat.ATTACK to 6)) }.check("punishment", 200)
    }

    @Test
    fun `Rage raises the Attack with each hit until something else is done`() {
        val state = duel(plain(charizard, "rage", "splash"), plain(SNORLAX, "tackle", "double-kick", "sonic-boom")).sturdy()
        val once = state.play("rage", "tackle")
        assertEquals(listOf(StatChanged(me, Stat.ATTACK, 1, 1)), once.all<StatChanged>())
        assertTrue(MessageKey.RAGING in once.told(me))
        assertEquals(2, state.play("rage", "double-kick").mine.stage(Stat.ATTACK))
        assertEquals(1, state.withRival { it.copy(lockTurns = 2) }.play("rage", "sonic-boom").mine.stage(Stat.ATTACK))
        // The next move ends it before the hit comes
        assertEquals(1, once.state.play("splash", "tackle").mine.stage(Stat.ATTACK))
        // One that misses gets nobody angry
        val missed = state.withPlayer { it.copy(lockTurns = 0) }.withRival { it.copy(stages = mapOf(Stat.EVASION to 6)) }.play("rage", "tackle")
        assertEquals(1, missed.all<Missed>().size)
        assertEquals(0, missed.mine.stage(Stat.ATTACK))
    }

    @Test
    fun `Temper Flare doubles after a move that has failed, and Trump Card with few PP`() {
        arena("temper-flare").check("temper-flare", 75)
        arena("temper-flare").player { it.copy(lastFailed = true) }.check("temper-flare", 150)
        for ((pp, power) in listOf(5 to 40, 4 to 50, 3 to 60, 2 to 80, 1 to 200)) {
            arena("trump-card").player { it.copy(moves = listOf(BattleMove("trump-card", pp, 5))) }.check("trump-card", power)
        }
        // Brought out by Metronome, the PP that count are its own
        val called = duel(plain(charizard, "metronome")).sturdy().player { it.copy(moves = listOf(BattleMove("metronome", 1, 10))) }
        val turn = called.withRival { it.copy(typeOverride = listOf("normal")) }.play("metronome", random = metronome("trump-card"))
        val target = called.rival.current.copy(typeOverride = listOf("normal"))
        assertEquals(damage(called.player.current, target, 200, "normal", false), turn.hits().single())
    }

    // Type, class and hits

    @Test
    fun `Flying Press is of Fighting and of Flying at once`() {
        fun multiplier(vararg types: String) =
            multiplierOf(Pokedex.move("flying-press"), combatant(plain(charizard, "splash")), combatant(plain(SNORLAX, "splash")).copy(typeOverride = types.toList()))
        assertEquals(2.0, multiplier("normal"))
        assertEquals(4.0, multiplier("fighting", "ice"))
        assertEquals(0.5, multiplier("electric"))
        assertEquals(0.0, multiplier("ghost"))
        assertEquals(1.0, multiplier("rock"))
    }

    @Test
    fun `those that press do not miss who has minimized itself, and hit it twice as hard`() {
        for (move in BattleConfig.STOMPING) {
            val state = arena(move, user = VULPIX).withPlayer { it.copy(lockTurns = 0) }
                .withRival { it.copy(stages = mapOf(Stat.EVASION to 6)) }
            assertEquals(1, state.play(move).all<Missed>().size, move)
            val small = state.withRival { it.copy(volatiles = setOf(Volatile.MINIMIZED)) }.play(move)
            assertEquals(1, small.hits().size, move)
        }
        arena("steamroller").withRival { it.copy(volatiles = setOf(Volatile.MINIMIZED)) }.check("steamroller", 130)
    }

    @Test
    fun `Hidden Power is always a Dark move, and Conversion takes it for one of Normal`() {
        assertEquals("dark", Pokedex.move("hidden-power").type)
        arena("hidden-power").check("hidden-power", 60, "dark")
        val turn = arena("hidden-power", target = GASTLY).play("hidden-power")
        assertEquals(2.0, turn.all<BattleEvent.Effectiveness>().single().multiplier)
        val converted = duel(plain(charizard, "hidden-power", "conversion")).play("conversion")
        assertEquals(listOf("normal"), converted.mine.types)
    }

    @Test
    fun `Hydro Steam gains from the sun and from the rain`() {
        fun dealt(weather: Weather?, move: String = "hydro-steam") =
            arena(move).let { if (weather == null) it else it.under(weather) }.play(move).hits().single()
        val usual = dealt(null)
        assertTrue(dealt(Weather.SUN) in usual * 3 / 2 - 1..usual * 3 / 2 + 1)
        assertEquals(dealt(Weather.RAIN), dealt(Weather.SUN))
        assertTrue(dealt(Weather.SUN, "surf") < dealt(null, "surf"))
    }

    @Test
    fun `Weather Ball and Terrain Pulse take their type, and twice the power, from the field`() {
        arena("weather-ball").check("weather-ball", 50, "normal")
        val balls = mapOf(Weather.SUN to "fire", Weather.RAIN to "water", Weather.SANDSTORM to "rock", Weather.SNOW to "ice", Weather.HEAVY_RAIN to "water", Weather.EXTREME_SUN to "fire")
        for ((weather, type) in balls) arena("weather-ball").under(weather).check("weather-ball", 100, type)
        arena("weather-ball").under(Weather.STRONG_WINDS).check("weather-ball", 50, "normal")
        val umbrella = arena("weather-ball").under(Weather.RAIN).player { it.copy(heldItem = "utility-umbrella") }
        umbrella.check("weather-ball", 50, "normal")

        val pulses = mapOf(Terrain.ELECTRIC to "electric", Terrain.GRASSY to "grass", Terrain.MISTY to "fairy", Terrain.PSYCHIC to "psychic")
        for ((terrain, type) in pulses) {
            arena("terrain-pulse", user = VULPIX).on(terrain).check("terrain-pulse", 100, type)
            arena("terrain-pulse").on(terrain).check("terrain-pulse", 50, "normal")
        }
        arena("terrain-pulse", user = VULPIX).check("terrain-pulse", 50, "normal")
    }

    @Test
    fun `Revelation Dance is of the first type of who uses it`() {
        arena("revelation-dance").check("revelation-dance", 90, "fire")
        arena("revelation-dance").player { it.copy(typeOverride = listOf("water")) }.check("revelation-dance", 90, "water")
        // With its flames gone it is of its other one, or of none
        arena("revelation-dance").player { it.copy(typeOverride = listOf(NO_TYPE, "flying")) }.check("revelation-dance", 90, "flying")
        arena("revelation-dance", target = GASTLY).player { it.copy(typeOverride = listOf(NO_TYPE)) }.check("revelation-dance", 90, NO_TYPE)
    }

    @Test
    fun `an item gives its type to some`() {
        val given = listOf(
            Triple("judgment", "splash-plate", "water"), Triple("judgment", "pixie-plate", "fairy"), Triple("judgment", "mystic-water", "normal"),
            Triple("multi-attack", "electric-memory", "electric"), Triple("multi-attack", null, "normal"),
            Triple("techno-blast", "burn-drive", "fire"), Triple("techno-blast", "chill-drive", "ice"), Triple("techno-blast", null, "normal"),
            // Only Ogerpon can wear them
            Triple("ivy-cudgel", "hearthflame-mask", "grass"),
        )
        val user = combatant(plain(charizard, "splash"))
        for ((move, item, type) in given) {
            val data = Pokedex.move(move)
            assertEquals(type, data.usedBy(user.copy(heldItem = item), user, Conditions()).type, "$move with $item")
            assertEquals(data.type, data.usedBy(user.copy(heldItem = item, embargo = 3), user, Conditions()).type, "$move under Embargo")
        }
        val ogerpon = user.copy(pokemon = user.pokemon.copy(pokemonId = 1017), typeOverride = listOf("grass"))
        assertEquals("fire", Pokedex.move("ivy-cudgel").usedBy(ogerpon.copy(heldItem = "hearthflame-mask"), user, Conditions()).type)
    }

    @Test
    fun `the higher of the two attacks makes them physical or special`() {
        for (move in listOf("tera-blast", "photon-geyser")) {
            val power = checkNotNull(Pokedex.move(move).power)
            arena(move).player { it.copy(stats = it.stats.copy(attack = 100, specialAttack = 101)) }.check(move, power, physical = false)
            arena(move).player { it.copy(stats = it.stats.copy(attack = 102, specialAttack = 101)) }.check(move, power, physical = true)
            // As they have been raised
            arena(move).player { it.copy(stats = it.stats.copy(attack = 60, specialAttack = 101), stages = mapOf(Stat.ATTACK to 2)) }
                .check(move, power, physical = true)
        }
        // It lowers nothing, and it is Counter who gives it back
        val blast = arena("tera-blast", reply = "counter").player { it.copy(stats = it.stats.copy(attack = 200)) }.play("tera-blast", "counter")
        assertEquals(emptyMap(), blast.mine.stages)
        assertEquals(2 * blast.hits().single(), blast.hits(me).single())
        arena("tera-starstorm").check("tera-starstorm", 120, "normal")
        // Weak Armor also sees how it has been used
        val worn = arena("tera-blast").player { it.copy(stats = it.stats.copy(attack = 200)) }.withRival { it.copy(abilityOverride = "weak-armor") }
        assertEquals(-1, worn.play("tera-blast").theirs.stage(Stat.DEFENSE))
        assertEquals(0, arena("tera-blast").withRival { it.copy(abilityOverride = "weak-armor") }.play("tera-blast").theirs.stage(Stat.DEFENSE))
    }

    @Test
    fun `Photon Geyser goes through abilities, and nothing is left of it afterwards`() {
        val state = arena("photon-geyser").withRival { it.copy(abilityOverride = "multiscale") }
        val plain = arena("photon-geyser").play("photon-geyser")
        val turn = state.play("photon-geyser")
        assertEquals(plain.hits(), turn.hits())
        assertEquals(emptySet(), turn.mine.volatiles)
        val psychic = arena("psychic").withRival { it.copy(abilityOverride = "multiscale") }
        assertTrue(psychic.play("psychic").hits().single() < arena("psychic").play("psychic").hits().single())
    }

    @Test
    fun `Shell Side Arm is as strong as it can be, and only touches when it is physical`() {
        fun arm(attack: Int, special: Int) = arena("shell-side-arm")
            .player { it.copy(stats = it.stats.copy(attack = attack, specialAttack = special)) }
            .withRival { it.copy(stats = it.stats.copy(defense = 100, specialDefense = 100), abilityOverride = "static") }
        fun TurnResult.numbed() = all<StatusApplied>().any { it.side == me && it.status == Status.PARALYSIS }
        arm(200, 100).check("shell-side-arm", 90, physical = true)
        arm(100, 200).check("shell-side-arm", 90, physical = false)
        assertTrue(arm(200, 100).play("shell-side-arm", random = Always(25)).numbed())
        assertFalse(arm(100, 200).play("shell-side-arm", random = Always(25)).numbed())
        // Chance has it when both would do the same
        assertTrue(arm(100, 100).play("shell-side-arm", random = Lucky()).numbed())
        assertFalse(arm(100, 100).play("shell-side-arm", random = Unlucky()).numbed())
        assertEquals(emptySet(), arm(200, 100).play("shell-side-arm").mine.volatiles)
    }

    @Test
    fun `Secret Sword hits the Defense`() {
        val state = arena("secret-sword")
        val usual = state.play("secret-sword").hits().single()
        assertEquals(usual, state.withRival { it.copy(stages = mapOf(Stat.SPECIAL_DEFENSE to 6)) }.play("secret-sword").hits().single())
        assertTrue(state.withRival { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.play("secret-sword").hits().single() < usual / 3)
    }

    @Test
    fun `Secret Power does what the terrain says`() {
        fun effect(terrain: Terrain?, value: Int) = arena("secret-power").let { if (terrain == null) it else it.on(terrain) }
            .play("secret-power", random = Always(value))
        val given = mapOf(null to Status.PARALYSIS, Terrain.ELECTRIC to Status.PARALYSIS, Terrain.GRASSY to Status.SLEEP)
        for ((terrain, status) in given) {
            assertEquals(listOf(status), effect(terrain, 29).all<StatusApplied>().map { it.status }, "$terrain")
            assertEquals(emptyList(), effect(terrain, 30).all<StatusApplied>(), "$terrain")
        }
        for ((terrain, stat) in mapOf(Terrain.MISTY to Stat.SPECIAL_ATTACK, Terrain.PSYCHIC to Stat.SPEED)) {
            assertEquals(mapOf(stat to -1), effect(terrain, 29).theirs.stages, "$terrain")
            assertEquals(emptyMap(), effect(terrain, 30).theirs.stages, "$terrain")
        }
    }

    @Test
    fun `Triple Kick and Triple Axel grow with each hit and stop at the first that misses`() {
        for ((move, power) in listOf("triple-kick" to 10, "triple-axel" to 20)) {
            val state = arena(move).withPlayer { it.copy(lockTurns = 0) }
            val expected = (1..3).map { damage(state.player.current, state.rival.current, it * power, Pokedex.move(move).type, true) }
            assertEquals(expected, state.play(move, random = Hundreds(0, 0, 0)).hits())
            assertEquals(expected.take(2), state.play(move, random = Hundreds(0, 0, 90)).hits())
            assertEquals(expected.take(1), state.play(move, random = Hundreds(89, 90)).hits())
            assertEquals(emptyList(), state.play(move, random = Hundreds(90)).hits())
            // Skill Link and Loaded Dice only aim once
            for (sure in listOf<(Combatant) -> Combatant>({ it.copy(abilityOverride = "skill-link") }, { it.copy(heldItem = "loaded-dice") })) {
                assertEquals(expected, state.withPlayer(sure).play(move, random = Hundreds(0, 99, 99)).hits())
            }
        }
    }

    @Test
    fun `what answers to a hit does it once for each one that has landed`() {
        val state = arena("triple-kick").withPlayer { it.copy(lockTurns = 0) }.withRival { it.copy(heldItem = "rocky-helmet") }
        assertEquals(2, state.play("triple-kick", random = Hundreds(0, 0, 90)).lostTo(DamageSource.ITEM).size)
        assertEquals(3, state.play("triple-kick", random = Hundreds(0, 0, 0)).lostTo(DamageSource.ITEM).size)
    }

    @Test
    fun `Population Bomb hits up to 10 times`() {
        val state = arena("population-bomb").withPlayer { it.copy(lockTurns = 0) }
        assertEquals(10, state.play("population-bomb", random = Always(0)).hits().size)
        assertEquals(4, state.play("population-bomb", random = Hundreds(0, 0, 0, 0, 95)).hits().size)
        val dice = state.withPlayer { it.copy(heldItem = "loaded-dice") }
        assertEquals(10, dice.play("population-bomb", random = Always(0)).hits().size)
        assertEquals(4, dice.play("population-bomb", random = Hundreds(0)).hits().size)
    }

    @Test
    fun `Ice Ball doubles for five turns, and stops when it misses`() {
        val state = arena("ice-ball")
        val turn = state.withPlayer { it.copy(lockTurns = 9) }.play("ice-ball")
        val expected = (0..4).map { damage(state.player.current, state.rival.current, 30 shl it, "ice", true) }
        assertEquals(expected, turn.hits())
        assertNull(turn.mine.lock)
        val curled = state.withPlayer { it.copy(lockTurns = 9, volatiles = setOf(Volatile.CURLED)) }.play("ice-ball")
        assertEquals(damage(state.player.current, state.rival.current, 60, "ice", true), curled.hits().first())
        // The second one, once the aim is over, misses
        val missed = state.withPlayer { it.copy(lockTurns = 0) }.play("ice-ball", random = Hundreds(0, 95))
        assertEquals(1, missed.hits().size)
        assertEquals(1, missed.all<Missed>().size)
    }

    // Damage that does not depend on the stats

    @Test
    fun `some always take the same HP, and others half or by the level`() {
        assertEquals(listOf(40), arena("dragon-rage").play("dragon-rage").hits())
        assertEquals(listOf(20), arena("sonic-boom").play("sonic-boom").hits())
        assertEquals(emptyList(), arena("sonic-boom", target = GASTLY).play("sonic-boom").hits())
        for (move in listOf("natures-madness", "ruination")) {
            assertEquals(listOf(500), arena(move).withRival { it.copy(hp = 1001) }.play(move).hits())
            assertEquals(listOf(1), arena(move).withRival { it.copy(hp = 1) }.play(move).hits())
        }
        for ((roll, amount) in listOf(0 to 25, 50 to 50, 100 to 75)) {
            assertEquals(listOf(amount), arena("psywave").play("psywave", random = Draws(101, roll)).hits())
        }
        val beginner = arena("psywave").withPlayer { it.copy(pokemon = it.pokemon.copy(level = 1)) }
        assertEquals(listOf(1), beginner.play("psywave", random = Draws(101, 0)).hits())
    }

    // Families

    @Test
    fun `eight more leave their user resting, but not when they miss`() {
        for (move in BattleConfig.RECHARGING - setOf("hyper-beam", "giga-impact")) {
            // The turn of rest is played at once
            val turn = arena(move).play(move)
            assertEquals(1, turn.hits().size, move)
            assertTrue(MessageKey.RECHARGING in turn.told(me), move)
            assertNull(turn.mine.lock)
        }
        assertEquals(10, BattleConfig.RECHARGING.size)
        val missed = arena("blast-burn").withPlayer { it.copy(lockTurns = 0) }.play("blast-burn")
        assertFalse(MessageKey.RECHARGING in missed.told(me))
    }

    @Test
    fun `half the HP is the price of three, and Chloroblast is only paid when it hits`() {
        fun lost(state: BattleState, move: String) = state.play(move).lostTo(DamageSource.RECOIL).map { it.amount }
        for (move in BattleConfig.COSTLY) {
            val state = arena(move).withPlayer { it.copy(stats = it.stats.copy(hp = 1001), hp = 1001) }
            assertEquals(listOf(501), lost(state, move), move)
            assertEquals(emptyList(), lost(state.withPlayer { it.copy(abilityOverride = "magic-guard") }, move), move)
            val shielded = state.withRival { it.copy(stats = it.stats.copy(speed = 999), moves = listOf(BattleMove("protect", 5, 5))) }
            val price = if (move == "chloroblast") emptyList() else listOf(501)
            assertEquals(price, shielded.play(move, "protect").lostTo(DamageSource.RECOIL).map { it.amount }, move)
            val rocky = lost(state.withPlayer { it.copy(abilityOverride = "rock-head") }, move)
            assertEquals(price, rocky, move)
        }
        // Damp does not even let it try, and Flash Fire does not make it cheaper
        val damp = arena("mind-blown").withRival { it.copy(abilityOverride = "damp") }.play("mind-blown")
        assertTrue(damp.failed())
        assertEquals(emptyList(), damp.lostTo(DamageSource.RECOIL))
        assertEquals(1, lost(arena("mind-blown").withRival { it.copy(abilityOverride = "flash-fire") }, "mind-blown").size)
    }

    @Test
    fun `Misty Explosion makes its user faint, and Damp stops it`() {
        assertTrue(arena("misty-explosion").play("misty-explosion").mine.fainted)
        val damp = arena("misty-explosion").withRival { it.copy(abilityOverride = "damp") }.play("misty-explosion")
        assertTrue(damp.failed())
        assertFalse(damp.mine.fainted)
    }

    @Test
    fun `Jump Kick and Supercell Slam hurt their user when they do not hit, whatever the reason`() {
        for (move in listOf("jump-kick", "supercell-slam")) {
            val state = arena(move)
            assertEquals(emptyList(), state.play(move).lostTo(DamageSource.CRASH))
            assertEquals(HP / 2, state.withPlayer { it.copy(lockTurns = 0) }.play(move).lostTo(DamageSource.CRASH).single().amount)
        }
        assertEquals(1, arena("jump-kick", target = GASTLY).play("jump-kick").lostTo(DamageSource.CRASH).size)
        assertEquals(1, arena("supercell-slam").withRival { it.copy(abilityOverride = "volt-absorb") }.play("supercell-slam").lostTo(DamageSource.CRASH).size)
    }

    @Test
    fun `Hold Back leaves 1 HP, and Gravity keeps those that jump on the ground`() {
        assertEquals(1, arena("hold-back").withRival { it.copy(hp = 2) }.play("hold-back").theirs.hp)
        val user = combatant(plain(charizard, "splash"))
        for (move in listOf("jump-kick", "floaty-fall", "flying-press")) {
            assertTrue(user.copy(volatiles = setOf(Volatile.HEAVY)).tooHeavyFor(move), move)
            assertFalse(user.tooHeavyFor(move), move)
        }
    }

    @Test
    fun `Raging Fury goes on and leaves its user confused`() {
        val turn = arena("raging-fury").play("raging-fury", random = Lucky())
        assertEquals(2, turn.hits().size)
        assertEquals(listOf(Status.CONFUSION), turn.all<StatusApplied>().filter { it.side == me }.map { it.status })
    }

    @Test
    fun `five more hold their target, hurt it and let it go`() {
        for (move in listOf("clamp", "infestation", "magma-storm", "snap-trap", "thunder-cage")) {
            val first = arena(move).play(move)
            assertTrue(MessageKey.TRAPPED in first.told(foe), move)
            assertEquals(HP / 8, first.lostTo(DamageSource.TRAP).single().amount, move)
            var state = first.state.withPlayer { it.copy(moves = listOf(BattleMove("splash", 40, 40))) }
            var ended = false
            var hurt = 1
            while (!ended) {
                val turn = state.play("splash")
                ended = MessageKey.TRAP_ENDED in turn.told(foe)
                hurt += turn.lostTo(DamageSource.TRAP).size
                state = turn.state
            }
            assertTrue(hurt in 4..5, move)
        }
        // It cannot leave meanwhile
        val held = teams(listOf(plain(charizard, "clamp")), listOf(plain(SNORLAX, "splash"), plain(RATTATA, "splash"))).sturdy().play("clamp")
        assertTrue(held.state.trapped(foe))
    }

    // Heat

    @Test
    fun `their own heat thaws who uses them, and some thaw who takes them`() {
        val ice = { one: Combatant -> one.copy(status = Status.FREEZE) }
        for (move in listOf("burn-up", "pyro-ball", "sacred-fire", "scald", "scorching-sands", "sizzly-slide", "steam-eruption", "fusion-flare", "hydro-steam", "matcha-gotcha")) {
            // Nobody else would thaw with this draw
            val own = arena(move).withPlayer(ice).play(move)
            assertEquals(listOf(StatusCured(me, Status.FREEZE)), own.all<StatusCured>(), move)
            assertEquals(1, own.hits().size, move)
            val other = arena(move, target = VULPIX).withRival(ice).withPlayer { it.copy(stats = it.stats.copy(speed = 999)) }.play(move)
            assertTrue(StatusCured(foe, Status.FREEZE) in other.events, move)
        }
        val surf = arena("surf").withPlayer(ice).play("surf")
        assertTrue(MessageKey.FROZEN in surf.told(me))
        assertFalse(StatusCured(foe, Status.FREEZE) in arena("surf").withRival(ice).play("surf").events)
        // Burn Up only does it while its user has flames
        val cold = arena("burn-up", user = SNORLAX).withPlayer(ice).play("burn-up")
        assertTrue(MessageKey.FROZEN in cold.told(me))
    }

    @Test
    fun `Scald burns 3 times out of 10, but not who is still frozen`() {
        assertEquals(1, arena("scald").play("scald", random = Always(29)).all<StatusApplied>().size)
        assertEquals(0, arena("scald").play("scald", random = Always(30)).all<StatusApplied>().size)
        val frozen = arena("scald").withRival { it.copy(status = Status.FREEZE) }.play("scald", random = Always(29))
        assertNull(frozen.theirs.status)
    }

    @Test
    fun `Burn Up leaves its user without its Fire type, and then it cannot be used`() {
        val state = arena("burn-up")
        val turn = state.play("burn-up")
        assertTrue(MessageKey.BURNT_OUT in turn.told(me))
        assertEquals(listOf(NO_TYPE, "flying"), turn.mine.types)
        assertTrue(turn.state.play("burn-up").failed())
        assertEquals(listOf("flying"), turn.state.viewFor(me).player.members.first().types)
        // A plain Fire type is of none, and there is nothing to copy from it
        val plain = arena("burn-up", user = VULPIX, reply = "reflect-type").play("burn-up", "reflect-type")
        assertEquals(listOf(NO_TYPE), plain.mine.types)
        assertTrue(plain.failed(foe))
        assertEquals(1.0, multiplierOf(Pokedex.move("surf"), plain.theirs, plain.mine))
        assertEquals(listOf("fire"), plain.mine.recalled().types)
        assertTrue(arena("burn-up", user = SNORLAX).play("burn-up").failed())
    }

    // What the block before left

    @Test
    fun `Confide, Decorate and Tearful Look go through Protect`() {
        val changes = mapOf(
            "confide" to mapOf(Stat.SPECIAL_ATTACK to -1),
            "tearful-look" to mapOf(Stat.ATTACK to -1, Stat.SPECIAL_ATTACK to -1),
            "decorate" to mapOf(Stat.ATTACK to 2, Stat.SPECIAL_ATTACK to 2),
        )
        for ((move, stages) in changes) assertEquals(stages, arena(move, reply = "protect").play(move, "protect").theirs.stages, move)
        assertEquals(emptyMap(), arena("confide").withRival { it.copy(abilityOverride = "soundproof") }.play("confide").theirs.stages)
    }

    @Test
    fun `Aura Wheel and Dark Void are only for Morpeko and Darkrai`() {
        for ((move, id) in mapOf("aura-wheel" to 877, "dark-void" to 491)) {
            assertTrue(arena(move).play(move).failed(), move)
            val owner = arena(move).withPlayer { it.copy(pokemon = it.pokemon.copy(pokemonId = id), typeOverride = listOf("dark")) }
            val done = owner.play(move)
            assertFalse(done.failed(), move)
            if (move == "dark-void") assertEquals(Status.SLEEP, done.theirs.status) else assertEquals(1, done.mine.stage(Stat.SPEED))
        }
    }

    @Test
    fun `Matcha Gotcha gives back half of what it takes, and Wide Guard stops it`() {
        val state = arena("matcha-gotcha", reply = "wide-guard").withPlayer { it.copy(hp = 100) }
        val turn = arena("matcha-gotcha").withPlayer { it.copy(hp = 100) }.play("matcha-gotcha", random = Always(19))
        assertEquals(turn.hits().single() / 2, turn.all<BattleEvent.Heal>().single().amount)
        assertEquals(Status.BURN, turn.theirs.status)
        assertEquals(0, state.play("matcha-gotcha", "wide-guard").hits().size)
    }

    @Test
    fun `no powder does anything to the Grass types`() {
        val cotton = arena("cotton-spore").play("cotton-spore")
        assertEquals(mapOf(Stat.SPEED to -2), cotton.theirs.stages)
        for (move in listOf("cotton-spore", "sleep-powder", "stun-spore", "poison-powder", "spore")) {
            val turn = arena(move, target = BULBASAUR).play(move)
            assertTrue(MessageKey.NO_EFFECT in turn.told(foe), move)
            assertEquals(emptyMap(), turn.theirs.stages)
            assertNull(turn.theirs.status)
        }
    }

    // Everything together

    @Test
    fun `a battle saved halfway keeps all they leave`() {
        fun BattleState.reloaded() = Json.decodeFromString<BattleState>(Json.encodeToString(this))
        val ball = arena("ice-ball").withPlayer { it.copy(lock = Lock(LockKind.ROLLOUT, "ice-ball", 2), lockTurns = 9) }
        assertEquals(ball.play("ice-ball").hits(), ball.reloaded().play("ice-ball").hits())
        val rage = arena("rage").play("rage").state
        assertEquals(rage, rage.reloaded())
        assertTrue(Volatile.RAGING in rage.reloaded().player.current.volatiles)
        val fused = arena("fusion-bolt").play("fusion-bolt").state
        assertEquals(Fused("fusion-bolt", fused.turn), assertNotNull(fused.reloaded().fused))
        val burnt = arena("burn-up").play("burn-up").state
        assertEquals(listOf(NO_TYPE, "flying"), burnt.reloaded().player.current.types)
    }

    @Test
    fun `the moves that cannot be brought out, copied or repeated are the official ones`() {
        assertTrue(METRONOME_MOVES.containsAll(listOf("blast-burn", "hidden-power", "ice-ball", "trump-card", "ivy-cudgel", "tera-blast")))
        val never = listOf("apple-acid", "body-press", "mind-blown", "pyro-ball", "population-bomb", "steam-eruption", "tera-starstorm", "zippy-zap")
        assertEquals(emptyList(), never.filter { it in METRONOME_MOVES })

        fun after(copier: String, move: String) = duel(plain(charizard, copier), plain(SNORLAX, move)).withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
            .withRival { it.copy(lastMove = move) }.play(copier, move)
        for (copier in listOf("copycat", "mimic")) {
            for (move in listOf("tera-starstorm", "behemoth-bash", "chatter", "wicked-torque")) assertTrue(after(copier, move).failed(), "$copier $move")
            assertFalse(after(copier, "tera-blast").failed(), copier)
        }
        val asleep = duel(plain(charizard, SLEEP_TALK, "chatter", "dynamax-cannon", "combat-torque")).withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }
        assertTrue(asleep.play(SLEEP_TALK).failed())
        val repeated = duel(plain(charizard, "encore"), plain(SNORLAX, "dynamax-cannon")).withRival { it.copy(lastMove = "dynamax-cannon") }
        assertTrue(repeated.play("encore", "dynamax-cannon").failed())
    }

    // What the rival makes of them

    private fun choice(target: Int, vararg moves: String, change: (BattleState) -> BattleState = { it }): String {
        val state = teams(listOf(plain(target, "splash")), listOf(plain(charizard, *moves)), TRAINER.copy(difficulty = Difficulty.HARD))
            .let { it.withPlayer { one -> one.copy(stats = one.stats.copy(hp = HP), hp = HP) } }
        return (BattleAi.action(change(state), Unlucky()) as Action.UseMove).move
    }

    @Test
    fun `the rival does not choose what cannot work`() {
        assertEquals("tackle", choice(SNORLAX, "burn-up", "tackle") { s -> s.withRival { it.copy(typeOverride = listOf(NO_TYPE, "flying")) } })
        assertEquals("burn-up", choice(SNORLAX, "burn-up", "tackle"))
        assertEquals("splash", choice(SNORLAX, "dark-void", "splash"))
        assertEquals("splash", choice(SNORLAX, "decorate", "splash"))
        assertEquals("splash", choice(BULBASAUR, "cotton-spore", "splash"))
        val damp = { s: BattleState -> s.withPlayer { it.copy(abilityOverride = "damp") }.read() }
        assertEquals("mind-blown", choice(SNORLAX, "mind-blown", "tackle"))
        assertEquals("tackle", choice(SNORLAX, "mind-blown", "tackle", change = damp))
    }

    @Test
    fun `the rival knows how strong they are as things are`() {
        fun weak(state: BattleState) = state.withRival { it.copy(hp = 10) }
        assertEquals("eruption", choice(SNORLAX, "eruption", "flamethrower"))
        assertEquals("flamethrower", choice(SNORLAX, "eruption", "flamethrower", change = ::weak))
        assertEquals("swift", choice(SNORLAX, "weather-ball", "swift"))
        assertEquals("weather-ball", choice(SNORLAX, "weather-ball", "swift") { it.under(Weather.SUN) })
        assertEquals("facade", choice(SNORLAX, "facade", "strength") { s -> s.withRival { it.copy(status = Status.POISON) } })
        assertEquals("strength", choice(SNORLAX, "facade", "strength"))
        // Faster, it counts on twice the power
        assertEquals("bolt-beak", choice(SNORLAX, "bolt-beak", "wild-charge"))
        assertEquals("wild-charge", choice(SNORLAX, "bolt-beak", "wild-charge") { s -> s.withRival { it.copy(stats = it.stats.copy(speed = 1)) } })
    }

    @Test
    fun `the rival does not give up half its HP when it has no more, unless it wins with it`() {
        fun left(hp: Int) = { s: BattleState -> s.withRival { it.copy(hp = it.stats.hp * hp / 100) } }
        assertEquals("steel-beam", choice(SNORLAX, "steel-beam", "tackle"))
        assertEquals("tackle", choice(SNORLAX, "steel-beam", "tackle", change = left(45)))
        assertEquals("steel-beam", choice(SNORLAX, "steel-beam", "tackle") { left(45)(it).withPlayer { one -> one.copy(hp = 30) } })
        // It cannot finish anybody with Hold Back
        assertEquals("tackle", choice(RATTATA, "hold-back", "tackle") { s -> s.withPlayer { it.copy(hp = 1) } })
    }
}
