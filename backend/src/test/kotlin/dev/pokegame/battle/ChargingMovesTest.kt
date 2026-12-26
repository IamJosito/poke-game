package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val DRAGONITE = 149
private const val ONIX = 95

class ChargingMovesTest : DuelTest() {
    private val versus = versusRules(false)

    private fun friends(player: NewPokemon, rival: NewPokemon) = teams(listOf(player), listOf(rival), versus)

    /** One turn of a battle between two people, where a side that is locked has nothing to choose */
    private fun BattleState.both(mine: String, theirs: String, random: kotlin.random.Random = Unlucky()): TurnResult =
        BattleEngine.playVersus(
            this,
            mapOf(me to Action.UseMove(mine), foe to Action.UseMove(theirs)).filterKeys { it in awaiting },
            random,
        )

    private fun BattleState.under(weather: Weather) = copy(weather = WeatherState(weather, 5))

    @Test
    fun `each one takes a turn to get ready, tells it and strikes in the next one`() {
        val told = mapOf(
            "bounce" to MessageKey.SPRANG_UP, "electro-shot" to MessageKey.CHARGING_ELECTRO_SHOT, "fly" to MessageKey.FLEW_UP,
            "freeze-shock" to MessageKey.CHARGING_FREEZE_SHOCK, "ice-burn" to MessageKey.CHARGING_ICE_BURN,
            "meteor-beam" to MessageKey.CHARGING_METEOR_BEAM, "phantom-force" to MessageKey.VANISHED_PHANTOM,
            "razor-wind" to MessageKey.CHARGING_RAZOR_WIND, "shadow-force" to MessageKey.VANISHED_SHADOW,
            "skull-bash" to MessageKey.TUCKED_HEAD, "sky-drop" to MessageKey.TAKEN_UP,
            "solar-blade" to MessageKey.CHARGING_SOLAR_BLADE,
        )
        for ((move, key) in told) {
            val first = friends(plain(charizard, move), plain(SQUIRTLE, "splash")).withPlayer { it.copy(lockTurns = 5) }.both(move, "splash")
            assertTrue(key in first.told(me), move)
            assertEquals(emptyList(), first.all<MoveUsed>().filter { it.side == me }, move)
            assertEquals(emptyList(), first.lostTo(DamageSource.MOVE), move)
            assertEquals(Lock(LockKind.CHARGE, move), first.mine.lock, move)
            assertEquals(Pokedex.move(move).pp - 1, first.mine.moves.single().pp, move)
            val second = first.state.both(move, "splash")
            assertEquals(listOf(foe), second.lostTo(DamageSource.MOVE).map { it.side }, move)
            assertNull(second.mine.lock, move)
            assertEquals(Pokedex.move(move).pp - 1, second.mine.moves.single().pp, move)
        }
    }

    @Test
    fun `Geomancy raises three stats in its second turn`() {
        val first = friends(plain(charizard, "geomancy"), plain(SQUIRTLE, "splash")).both("geomancy", "splash")
        assertTrue(MessageKey.CHARGING_GEOMANCY in first.told(me))
        assertEquals(emptyMap(), first.mine.stages)
        val second = first.state.both("geomancy", "splash")
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to 2, Stat.SPECIAL_DEFENSE to 2, Stat.SPEED to 2), second.mine.stages)
    }

    @Test
    fun `some raise a stat as they get ready, also when they strike at once`() {
        for ((move, stat) in mapOf(
            "electro-shot" to Stat.SPECIAL_ATTACK, "meteor-beam" to Stat.SPECIAL_ATTACK, "skull-bash" to Stat.DEFENSE,
        )) {
            val first = friends(plain(charizard, move), plain(SQUIRTLE, "splash")).both(move, "splash")
            assertEquals(mapOf(stat to 1), first.mine.stages, move)
            assertEquals(mapOf(stat to 1), first.state.both(move, "splash").mine.stages, move)
            val herb = friends(plain(charizard, move).copy(heldItem = "power-herb"), plain(SQUIRTLE, "splash"))
                .withPlayer { it.copy(lockTurns = 5) }.both(move, "splash")
            assertEquals(mapOf(stat to 1), herb.mine.stages, move)
            assertEquals(1, herb.lostTo(DamageSource.MOVE).size, move)
        }
    }

    @Test
    fun `the sun is for Solar Blade and the rain for Electro Shot, which keep the Power Herb`() {
        fun first(move: String, weather: Weather?, item: String? = "power-herb") =
            friends(plain(charizard, move).copy(heldItem = item), plain(SQUIRTLE, "splash"))
                .let { if (weather == null) it else it.under(weather) }.both(move, "splash")
        for ((move, weather) in listOf("solar-blade" to Weather.SUN, "electro-shot" to Weather.RAIN)) {
            val ready = first(move, weather)
            assertEquals(1, ready.lostTo(DamageSource.MOVE).size, move)
            assertEquals("power-herb", ready.mine.heldItem, move)
        }
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to 1), first("electro-shot", Weather.RAIN).mine.stages)
        assertEquals(Lock(LockKind.CHARGE, "electro-shot"), first("electro-shot", Weather.SUN, null).mine.lock)
        assertEquals(Lock(LockKind.CHARGE, "solar-blade"), first("solar-blade", Weather.RAIN, null).mine.lock)
        // Under an umbrella neither gets to it
        assertEquals(Lock(LockKind.CHARGE, "electro-shot"), first("electro-shot", Weather.RAIN, "utility-umbrella").mine.lock)
    }

    @Test
    fun `any weather that hides the sun halves Solar Blade`() {
        fun dealt(weather: Weather?): Int {
            val ready = friends(plain(charizard, "solar-blade"), plain(SNORLAX, "splash"))
                .withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "solar-blade")) }
            return (if (weather == null) ready else ready.under(weather)).both("solar-blade", "splash").lostTo(DamageSource.MOVE).single().amount
        }
        assertTrue(dealt(Weather.RAIN) in dealt(null) / 2 - 2..dealt(null) / 2 + 2)
        assertTrue(dealt(Weather.SNOW) < dealt(null))
        assertEquals(dealt(null), dealt(Weather.SUN))
    }

    @Test
    fun `up in the air only some get to it, and Gust and Twister with twice the power`() {
        for (hiding in listOf("fly", "bounce")) {
            val up = friends(plain(charizard, hiding), plain(SNORLAX, "splash")).both(hiding, "splash").state
            fun hits(move: String) = up.copy(rival = Team(listOf(combatant(plain(SNORLAX, move)))))
                .withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }.both(hiding, move, Always(50))
            for (move in listOf("gust", "twister", "sky-uppercut", "thunder", "hurricane", "smack-down")) {
                assertTrue(hits(move).lostTo(DamageSource.MOVE).any { it.side == me }, "$hiding $move")
            }
            for (move in listOf("tackle", "swift", "earthquake", "surf")) {
                assertTrue(Missed(foe) in hits(move).events, "$hiding $move")
            }
            fun gust(state: BattleState) = state.copy(rival = Team(listOf(combatant(plain(SNORLAX, "gust")))))
                .both(hiding, "gust").lostTo(DamageSource.MOVE).first { it.side == me }.amount
            val slow = up.withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
            val onGround = friends(plain(charizard, "splash"), plain(SNORLAX, "gust")).both("splash", "gust").lostTo(DamageSource.MOVE).single().amount
            assertTrue(gust(slow) in 2 * onGround - 4..2 * onGround + 4, hiding)
        }
    }

    @Test
    fun `nothing gets to who has vanished but with No Guard or Lock-On`() {
        for (hiding in listOf("phantom-force", "shadow-force")) {
            val gone = friends(plain(charizard, hiding), plain(SNORLAX, "gust", "tackle")).both(hiding, "gust").state
                .withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
            assertTrue(Missed(foe) in gone.both(hiding, "gust").events)
            assertFalse(Missed(foe) in gone.withRival { it.copy(lockTurns = 2) }.both(hiding, "tackle").events)
            assertFalse(Missed(foe) in gone.withRival { it.copy(abilityOverride = "no-guard") }.both(hiding, "tackle").events)
        }
    }

    @Test
    fun `Struggle does not find who is up in the air either, nor does the grass heal it, but the sand hurts it`() {
        val up = friends(plain(PIKACHU, "fly"), plain(SNORLAX, "tackle")).both("fly", "tackle").state
            .withPlayer { it.copy(stats = it.stats.copy(speed = 1)) }
            .withRival { user -> user.copy(moves = user.moves.map { it.copy(pp = 0) }) }
        val struggling = BattleEngine.playVersus(up, mapOf(foe to Action.UseMove(BattleConfig.STRUGGLE)), Unlucky())
        assertTrue(Missed(foe) in struggling.events)
        assertEquals(emptyList(), struggling.lostTo(DamageSource.RECOIL))
        val hurt = friends(plain(PIKACHU, "fly"), plain(SNORLAX, "splash")).withPlayer { it.copy(hp = 20) }
        assertEquals(20, hurt.copy(terrain = TerrainState(Terrain.GRASSY, 5)).both("fly", "splash").mine.hp)
        assertTrue(hurt.under(Weather.SANDSTORM).both("fly", "splash").mine.hp < 20)
        assertEquals(20, hurt.copy(player = Team(listOf(combatant(plain(PIKACHU, "dig")).copy(hp = 20)))).under(Weather.SANDSTORM)
            .both("dig", "splash").mine.hp)
    }

    @Test
    fun `Phantom Force and Shadow Force go through what protects their target, and lift it`() {
        for (move in listOf("phantom-force", "shadow-force")) {
            val ready = friends(plain(charizard, move), plain(SQUIRTLE, "protect", "obstruct"))
                .withPlayer { it.copy(lock = Lock(LockKind.CHARGE, move)) }
            for (guard in listOf("protect", "obstruct")) {
                val hit = ready.both(move, guard)
                assertEquals(foe, hit.lostTo(DamageSource.MOVE).single().side)
                assertTrue(MessageKey.GUARD_BROKEN in hit.told(foe))
                assertEquals(emptyMap(), hit.mine.stages)
            }
        }
        val fly = friends(plain(charizard, "fly"), plain(SQUIRTLE, "protect")).withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "fly")) }
        assertEquals(emptyList(), fly.both("fly", "protect").lostTo(DamageSource.MOVE))
    }

    @Test
    fun `Bounce, Freeze Shock and Ice Burn may leave a status`() {
        for ((move, status) in mapOf(
            "bounce" to Status.PARALYSIS, "freeze-shock" to Status.PARALYSIS, "ice-burn" to Status.BURN,
        )) {
            val ready = friends(plain(charizard, move), plain(SNORLAX, "splash")).withPlayer { it.copy(lock = Lock(LockKind.CHARGE, move)) }
            assertEquals(listOf(StatusApplied(foe, status)), ready.both(move, "splash", Lucky()).all<StatusApplied>(), move)
            assertEquals(emptyList(), ready.both(move, "splash").all<StatusApplied>(), move)
        }
    }

    @Test
    fun `Gravity and Smack Down bring down who was up in the air, which loses its turn`() {
        for (move in listOf("fly", "bounce")) {
            val up = friends(plain(charizard, move), plain(SNORLAX, "gravity", "smack-down")).both(move, "gravity")
            // It was used after going up, in the same turn
            assertNull(up.mine.lock, move)
            assertTrue(MessageKey.GROUNDED in up.told(me), move)
            assertEquals(null, up.state.usableMoves(me).firstOrNull(), move)
            val hit = friends(plain(charizard, move), plain(SNORLAX, "smack-down")).both(move, "smack-down", Always(50))
            assertNull(hit.mine.lock, move)
            assertTrue(Volatile.GROUNDED in hit.mine.volatiles, move)
            assertEquals(emptyList(), hit.lostTo(DamageSource.MOVE).filter { it.side == foe }, move)
        }
        // Before it comes down, so it does nothing that turn
        val slow = friends(plain(charizard, "fly"), plain(SNORLAX, "smack-down"))
            .withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "fly"), stats = it.stats.copy(speed = 1)) }.both("fly", "smack-down", Always(50))
        assertEquals(listOf(me), slow.lostTo(DamageSource.MOVE).map { it.side })
        assertEquals(emptyList(), slow.all<MoveUsed>().filter { it.side == me })
    }

    @Test
    fun `whoever cannot act as it was to strike comes back, and has to start again`() {
        for ((move, key) in mapOf(
            "fly" to MessageKey.CAME_DOWN, "phantom-force" to MessageKey.REAPPEARED, "dig" to MessageKey.SURFACED,
        )) {
            val stopped = friends(plain(charizard, move), plain(SQUIRTLE, "splash"))
                .withPlayer { it.copy(lock = Lock(LockKind.CHARGE, move), status = Status.PARALYSIS) }.both(move, "splash", Lucky())
            assertTrue(key in stopped.told(me), move)
            assertNull(stopped.mine.lock, move)
        }
    }

    @Test
    fun `Sky Drop takes the one in front up, which loses its turns until it is dropped`() {
        val first = friends(plain(charizard, "sky-drop"), plain(SQUIRTLE, "tackle", "withdraw")).both("sky-drop", "tackle")
        assertTrue(MessageKey.TAKEN_UP in first.told(me))
        assertTrue(MessageKey.HELD_ALOFT in first.told(foe))
        assertTrue(first.theirs.aloft)
        assertEquals(emptyList(), first.all<Damage>())
        assertTrue(first.state.trapped(foe))
        assertFalse(BattleEngine.allows(first.state.copy(rival = first.state.rival.copy(members = first.state.rival.members + first.theirs)), foe, Action.Switch(1)))
        // Slower than who drops it, it acts as soon as it is down
        val second = first.state.both("sky-drop", "tackle")
        assertEquals(listOf(foe, me), second.lostTo(DamageSource.MOVE).map { it.side })
        assertFalse(second.theirs.aloft)
        // Faster, it is still up when its turn comes
        val faster = first.state.withRival { it.copy(stats = it.stats.copy(speed = 500)) }.both("sky-drop", "tackle")
        assertEquals(listOf(foe), faster.lostTo(DamageSource.MOVE).map { it.side })
        // As a battle that is loaded again
        assertEquals(first.state, Json.decodeFromString(Json.encodeToString(first.state)))
    }

    @Test
    fun `Sky Drop fails with who is too heavy, behind a Substitute, protected or out of reach`() {
        fun first(rival: NewPokemon, theirs: String, change: (Combatant) -> Combatant = { it }) =
            friends(plain(charizard, "sky-drop"), rival).withRival(change).both("sky-drop", theirs)
        val heavy = first(plain(ONIX, "splash"), "splash")
        assertTrue(MessageKey.TOO_HEAVY in heavy.told(foe))
        assertNull(heavy.mine.lock)
        val hidden = first(plain(SQUIRTLE, "splash"), "splash") { it.copy(substitute = 10) }
        assertTrue(hidden.failed())
        val guarded = first(plain(SQUIRTLE, "protect"), "protect")
        assertTrue(MessageKey.SHIELDED in guarded.told(foe))
        assertFalse(guarded.mine.lastFailed)
        val away = first(plain(SQUIRTLE, "dig"), "dig") { it.copy(lock = Lock(LockKind.CHARGE, "dig"), stats = it.stats.copy(speed = 1)) }
        assertTrue(Missed(me) in away.events)
        for (failed in listOf(heavy, hidden, guarded, away)) {
            assertFalse(failed.theirs.aloft)
            assertEquals(MoveUsed(me, "sky-drop"), failed.all<MoveUsed>().first { it.side == me })
        }
        // A Float Stone makes it light enough
        assertTrue(first(plain(ONIX, "splash").copy(heldItem = "float-stone"), "splash").theirs.aloft)
    }

    @Test
    fun `Sky Drop does nothing to a Flying type, though it takes it up all the same`() {
        val first = friends(plain(PIKACHU, "sky-drop"), plain(charizard, "splash")).both("sky-drop", "splash")
        assertTrue(first.theirs.aloft)
        val second = first.state.both("sky-drop", "splash")
        assertTrue(MessageKey.NO_EFFECT in second.told(foe))
        assertEquals(emptyList(), second.lostTo(DamageSource.MOVE))
        assertFalse(second.theirs.aloft)
    }

    @Test
    fun `whoever is up in the air is let go when the other one cannot drop it`() {
        val up = friends(plain(charizard, "sky-drop"), plain(SQUIRTLE, "splash")).both("sky-drop", "splash").state
        val stopped = up.withPlayer { it.copy(status = Status.PARALYSIS) }.both("sky-drop", "splash", Lucky())
        assertTrue(MessageKey.LET_GO in stopped.told(foe))
        assertFalse(stopped.theirs.aloft)
        val fallen = teams(listOf(plain(charizard, "sky-drop"), plain(RATTATA, "tackle")), listOf(plain(SQUIRTLE, "splash")), versus)
            .withPlayer { it.copy(hp = 1, status = Status.BURN) }.both("sky-drop", "splash")
        assertTrue(fallen.state.player.current.fainted)
        assertFalse(fallen.theirs.aloft)
        // The one it had taken up has fainted, so there is nobody to drop
        val changed = teams(listOf(plain(charizard, "sky-drop")), listOf(plain(SQUIRTLE, "splash"), plain(RATTATA, "splash")), versus)
            .withRival { it.copy(hp = 1, status = Status.BURN) }.both("sky-drop", "splash").state
        val next = BattleEngine.playVersus(changed, mapOf(foe to Action.Switch(1)), Unlucky()).state.both("sky-drop", "splash")
        assertTrue(next.failed())
        assertNull(next.mine.lock)
    }

    @Test
    fun `a Power Herb is of no use to Sky Drop, which still takes its two turns`() {
        val done = friends(plain(charizard, "sky-drop").copy(heldItem = "power-herb"), plain(SQUIRTLE, "splash")).both("sky-drop", "splash")
        assertTrue(done.all<Item>().isEmpty())
        assertEquals("power-herb", done.mine.heldItem)
        assertTrue(done.theirs.aloft)
        val dropped = done.state.both("sky-drop", "splash")
        assertEquals(listOf(foe), dropped.lostTo(DamageSource.MOVE).map { it.side })
        assertFalse(dropped.theirs.aloft)
    }

    @Test
    fun `Metronome can bring them out, and Sleep Talk only the two that came last`() {
        val called = duel(plain(charizard, "metronome")).play("metronome", random = metronome("fly"))
        assertEquals(1, called.all<MoveUsed>().count { it.side == me && it.move == "fly" })
        for ((move, works) in mapOf("fly" to false, "geomancy" to false, "electro-shot" to true, "meteor-beam" to true)) {
            val asleep = duel(plain(charizard, "sleep-talk", move)).withPlayer { it.copy(status = Status.SLEEP, statusTurns = 4) }.play("sleep-talk")
            assertEquals(works, asleep.all<StatChanged>().isNotEmpty(), move)
            assertEquals(!works, asleep.failed(), move)
        }
    }

    private fun thinker(vararg moves: String, rival: Int = charizard, foe: NewPokemon = plain(SNORLAX, "tackle")) =
        teams(listOf(foe, plain(RATTATA, "tackle")), listOf(plain(rival, *moves)), BattleRules(OpponentKind.TRAINER, Difficulty.HARD))

    private fun picks(state: BattleState) = (BattleAi.action(state, Unlucky()) as Action.UseMove).move

    @Test
    fun `a rival counts the turn they take, unless they need none`() {
        // Less than twice as strong as what strikes at once
        assertEquals("hyper-voice", picks(thinker("razor-wind", "hyper-voice")))
        assertEquals("solar-blade", picks(thinker("solar-blade", "leaf-blade").under(Weather.SUN)))
        assertEquals("leaf-blade", picks(thinker("solar-blade", "leaf-blade")))
        assertEquals("fly", picks(thinker("fly", "peck")))
        assertEquals("tackle", picks(thinker("sky-drop", "tackle")))
        assertEquals("tackle", picks(thinker("sky-drop", "tackle", foe = plain(DRAGONITE, "tackle"))))
    }

    @Test
    fun `a rival does not aim at who is out of reach before it comes back`() {
        val up = thinker("flamethrower", "splash", foe = plain(SNORLAX, "fly")).withPlayer { it.copy(lock = Lock(LockKind.CHARGE, "fly")) }
        assertEquals("splash", picks(up))
        assertEquals("flamethrower", picks(up.withRival { it.copy(stats = it.stats.copy(speed = 1)) }))
    }

    @Test
    fun `the screen is told who is out of sight`() {
        val up = friends(plain(charizard, "fly"), plain(SQUIRTLE, "splash")).both("fly", "splash").state
        assertEquals("fly", up.viewFor(me).player.members.single().hiding)
        assertEquals("fly", up.viewFor(foe).rival.members.single().hiding)
        val held = friends(plain(charizard, "sky-drop"), plain(SQUIRTLE, "splash")).both("sky-drop", "splash").state
        val seen = held.viewFor(me)
        assertEquals("sky-drop", seen.player.members.single().hiding)
        assertNull(seen.rival.members.single().hiding)
        assertTrue(seen.rival.members.single().aloft)
        assertFalse(held.both("sky-drop", "splash").state.viewFor(me).rival.members.single().aloft)
    }
}
