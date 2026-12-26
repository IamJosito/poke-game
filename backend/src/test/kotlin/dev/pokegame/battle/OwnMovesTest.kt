package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.battle.BattleEvent.Switched
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val PIDGEY = 16

class OwnMovesTest : DuelTest() {
    private fun BattleState.hurt(hp: Int) = withPlayer { it.copy(hp = hp) }

    // Recovering a little each turn

    @Test
    fun `Aqua Ring and Ingrain give back a sixteenth at the end of each turn`() {
        for ((move, source, key) in listOf(
            Triple("aqua-ring", HealSource.AQUA_RING, MessageKey.AQUA_RING),
            Triple("ingrain", HealSource.INGRAIN, MessageKey.INGRAINED),
        )) {
            val turn = duel(plain(charizard, move, "splash")).hurt(20).play(move)
            val part = turn.mine.stats.hp / 16
            assertEquals(listOf(key), turn.told(me))
            assertEquals(Heal(me, part, 20 + part, source), turn.all<Heal>().single())
            assertEquals(20 + 2 * part, turn.state.play("splash").mine.hp)
            assertTrue(turn.state.play(move).failed(), move)
        }
    }

    @Test
    fun `Ingrain keeps its user there, also from what would drag it out, and on the ground`() {
        val state = teams(
            listOf(plain(charizard, "ingrain", "splash"), plain(RATTATA, "splash")),
            listOf(plain(SNORLAX, "roar", "dragon-tail", "earthquake", "splash")),
        ).play("ingrain").state
        assertTrue(state.trapped(me))
        assertTrue(state.player.current.grounded)
        val roared = state.play("splash", "roar")
        assertTrue(MessageKey.ROOTED in roared.told(me))
        assertFalse(roared.failed(foe))
        assertTrue(roared.all<Switched>().isEmpty())
        val hit = state.play("splash", "dragon-tail", Lucky())
        assertEquals(1, hit.lostTo(DamageSource.MOVE).size)
        assertTrue(MessageKey.ROOTED in hit.told(me))
        assertTrue(hit.all<Switched>().isEmpty())
        assertTrue(state.play("splash", "earthquake").lostTo(DamageSource.MOVE).isNotEmpty())
    }

    @Test
    fun `a rooted Ghost may leave, and nobody else may flee`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        fun rooted(id: Int) = teams(listOf(plain(id, "ingrain"), plain(RATTATA)), listOf(plain(GEODUDE, "splash")), wild)
            .play("ingrain").state
        assertTrue(rooted(charizard).fleeBlocked())
        assertFalse(rooted(GASTLY).fleeBlocked())
        assertFalse(rooted(GASTLY).trapped(me))
    }

    // Critical hits and aim

    @Test
    fun `Focus Energy raises the critical rate by two until it leaves`() {
        val pumped = duel(plain(charizard, "focus-energy", "tackle", "slash"), plain(SNORLAX, "splash")).play("focus-energy")
        assertEquals(listOf(MessageKey.PUMPED), pumped.told(me))
        assertTrue(pumped.state.play("focus-energy").failed())
        // One in 2 with the usual rate, and always with a high one
        assertEquals(1, pumped.state.play("tackle", random = Draws(2, 0)).all<Critical>().size)
        assertEquals(0, pumped.state.play("tackle").all<Critical>().size)
        assertEquals(1, pumped.state.play("slash").all<Critical>().size)
        assertFalse(pumped.mine.recalled().focused)
    }

    @Test
    fun `Laser Focus makes the hits of the next turn critical, and no more`() {
        val state = duel(plain(charizard, "laser-focus", "tackle"), plain(SNORLAX, "splash")).play("laser-focus")
        assertEquals(listOf(MessageKey.CONCENTRATING), state.told(me))
        val next = state.state.play("tackle")
        assertEquals(1, next.all<Critical>().size)
        assertEquals(0, next.state.play("tackle").all<Critical>().size)
        assertEquals(1, state.state.play("laser-focus").mine.laserTurns)
        val armored = duel(plain(charizard, "tackle"), able("battle-armor", SNORLAX, "splash"))
            .withPlayer { it.copy(laserTurns = 1) }.play("tackle")
        assertEquals(0, armored.all<Critical>().size)
    }

    @Test
    fun `Lock-On never misses who was in front during the next turn`() {
        val moves = arrayOf("lock-on", "zap-cannon", "splash")
        val state = teams(
            listOf(plain(charizard, *moves)), listOf(plain(SNORLAX, "splash", "dig"), plain(RATTATA, "splash")),
        )
        val aimed = state.play("lock-on")
        assertEquals(listOf(MessageKey.LOCKED_ON), aimed.told(me))
        assertTrue(aimed.state.play("zap-cannon").all<Missed>().isEmpty())
        assertTrue(aimed.state.play("lock-on").failed())
        assertEquals(1, aimed.state.play("splash").state.play("zap-cannon").all<Missed>().size)
        val gone = BattleEngine.playTurn(aimed.state, Action.UseMove("zap-cannon"), Action.Switch(1), Unlucky())
        assertEquals(1, gone.all<Missed>().size)
    }

    @Test
    fun `Lock-On reaches who hides underground, and Protect stops it`() {
        val hidden = duel(plain(SNORLAX, "tackle"), plain(charizard, "dig")).withPlayer { it.copy(lockTurns = 2) }
        assertEquals(1, hidden.play("tackle", "dig").lostTo(DamageSource.MOVE).filter { it.side == foe }.size)
        assertEquals(1, hidden.withPlayer { it.copy(lockTurns = 0) }.play("tackle", "dig").all<Missed>().size)
        val guarded = duel(plain(charizard, "lock-on"), plain(GEODUDE, "protect")).play("lock-on", "protect")
        assertEquals(0, guarded.mine.lockTurns)
    }

    // Stats

    @Test
    fun `Acupressure raises by two one of the stats that can still go up`() {
        val state = duel(plain(charizard, "acupressure"))
        assertEquals(StatChanged(me, Stat.ATTACK, 2, 2), state.play("acupressure", random = Always(0)).all<StatChanged>().single())
        assertEquals(StatChanged(me, Stat.EVASION, 2, 2), state.play("acupressure").all<StatChanged>().single())
        val almost = state.withPlayer { user -> user.copy(stages = (Stat.entries - Stat.SPEED).associateWith { 6 }) }
        assertEquals(StatChanged(me, Stat.SPEED, 2, 2), almost.play("acupressure").all<StatChanged>().single())
        assertTrue(state.withPlayer { user -> user.copy(stages = Stat.entries.associateWith { 6 }) }.play("acupressure").failed())
    }

    @Test
    fun `Belly Drum gives up half the HP for the most Attack`() {
        val state = duel(plain(charizard, "belly-drum"))
        val max = state.player.current.stats.hp
        val turn = state.play("belly-drum")
        assertEquals(max - max / 2, turn.mine.hp)
        assertEquals(max / 2, turn.lostTo(DamageSource.SACRIFICE).single().amount)
        assertEquals(StatChanged(me, Stat.ATTACK, 6, 6), turn.all<StatChanged>().single())
        assertEquals(listOf(MessageKey.BELLY_DRUM), turn.told(me))
        val lowered = state.withPlayer { it.copy(stages = mapOf(Stat.ATTACK to -6)) }.play("belly-drum")
        assertEquals(6, lowered.mine.stage(Stat.ATTACK))

        val tired = state.hurt(max / 2).play("belly-drum")
        assertTrue(tired.failed())
        assertEquals(max / 2, tired.mine.hp)
        assertTrue(state.withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.play("belly-drum").failed())
    }

    // Healing

    @Test
    fun `Rest heals everything and sleeps for two turns`() {
        val state = duel(plain(charizard, "rest", "tackle"), plain(SNORLAX, "splash"))
            .withPlayer { it.copy(hp = 5, status = Status.BAD_POISON, statusTurns = 4) }
        val rested = state.play("rest")
        assertEquals(listOf(StatusApplied(me, Status.SLEEP)), rested.all<StatusApplied>())
        assertEquals(rested.mine.stats.hp, rested.mine.hp)
        assertEquals(Status.SLEEP, rested.mine.status)
        assertTrue(rested.lostTo(DamageSource.POISON).isEmpty())
        val first = rested.state.play("tackle")
        val second = first.state.play("tackle")
        assertEquals(listOf(MessageKey.ASLEEP), first.told(me))
        assertEquals(listOf(MessageKey.ASLEEP), second.told(me))
        val third = second.state.play("tackle")
        assertEquals(StatusCured(me, Status.SLEEP), third.all<StatusCured>().single())
        assertEquals(1, third.lostTo(DamageSource.MOVE).size)
    }

    @Test
    fun `Rest fails with all the HP, already asleep, or where nobody can sleep`() {
        val state = duel(plain(charizard, "rest"))
        assertTrue(state.play("rest").failed())
        val tired = state.hurt(5)
        assertTrue(tired.copy(terrain = TerrainState(Terrain.MISTY, 3)).withPlayer { it.copy(rooted = true) }.play("rest").failed())
        assertTrue(tired.copy(terrain = TerrainState(Terrain.ELECTRIC, 3)).withPlayer { it.copy(rooted = true) }.play("rest").failed())
        // A Flying type is out of reach of the terrain
        assertFalse(tired.copy(terrain = TerrainState(Terrain.ELECTRIC, 3)).play("rest").failed())
        assertTrue(tired.withRival { it.copy(lock = Lock(LockKind.UPROAR, "uproar", 2)) }.play("rest").failed())
        assertFalse(tired.copy(sides = mapOf(me to SideState(mapOf(Barrier.SAFEGUARD to 3)))).play("rest").failed())
    }

    @Test
    fun `an ability that keeps it awake stops Rest, also the one Worry Seed leaves`() {
        for (ability in listOf("insomnia", "vital-spirit")) {
            val awake = duel(able(ability, charizard, "rest")).hurt(5).play("rest")
            assertEquals(ability, awake.all<Ability>().single().ability)
            assertTrue(awake.failed())
            assertEquals(5, awake.mine.hp)
        }
        val leaf = duel(able("leaf-guard", charizard, "rest")).hurt(5)
        assertTrue(leaf.copy(weather = WeatherState(Weather.SUN, 3)).play("rest").failed())
        assertFalse(leaf.play("rest").failed())

        val asleep = duel(plain(SNORLAX, "rest", "splash"), plain(charizard, "worry-seed", "splash")).hurt(5)
            .play("rest", "splash").state.play("splash", "worry-seed")
        assertEquals(null, asleep.mine.status)
        assertTrue(asleep.state.hurt(5).play("rest", "splash").failed())
    }

    @Test
    fun `Heal Pulse heals half the HP of the one in front, rounded up`() {
        val state = duel(plain(charizard, "heal-pulse"), plain(GEODUDE, "protect", "splash"))
        val hurt = state.withRival { it.copy(hp = 1) }.play("heal-pulse")
        assertEquals((hurt.theirs.stats.hp + 1) / 2, hurt.all<Heal>().single().amount)
        assertEquals(foe, hurt.all<Heal>().single().side)
        assertTrue(state.play("heal-pulse").failed())
        assertEquals(1, state.withRival { it.copy(hp = 1) }.play("heal-pulse", "protect").theirs.hp)
    }

    @Test
    fun `Swallow heals by what is stockpiled, and spends it`() {
        val state = duel(plain(charizard, "swallow", "stockpile")).hurt(1)
        val max = state.player.current.stats.hp
        assertTrue(state.play("swallow").failed())
        for ((times, healed) in listOf(1 to max * 25 / 100, 2 to max / 2, 3 to max - 1)) {
            var stocked = state
            repeat(times) { stocked = stocked.play("stockpile").state }
            val turn = stocked.play("swallow")
            assertEquals(healed, turn.all<Heal>().single().amount, "$times")
            assertEquals(0, turn.mine.stockpile)
            assertEquals(0, turn.mine.stage(Stat.DEFENSE))
            assertEquals(listOf(MessageKey.STOCKPILE_ENDED), turn.told(me))
        }
        val full = state.hurt(max).play("stockpile").state.play("swallow")
        assertTrue(full.failed())
        assertEquals(0, full.mine.stockpile)
    }

    @Test
    fun `Aromatherapy cures the whole team, also those that are not out`() {
        val state = teams(
            listOf(plain(charizard, "aromatherapy"), plain(RATTATA, "splash"), plain(PIDGEY, "splash")),
            listOf(plain(GEODUDE, "splash")),
        )
        assertTrue(state.play("aromatherapy").failed())
        val members = state.player.members
        val ill = state.copy(
            player = state.player.copy(
                members = listOf(
                    members[0].copy(status = Status.BURN), members[1].copy(status = Status.SLEEP, statusTurns = 2),
                    members[2].copy(status = Status.POISON, hp = 0),
                ),
            ),
        ).withRival { it.copy(status = Status.PARALYSIS) }
        val turn = ill.play("aromatherapy", random = Always(50))
        assertEquals(MessageKey.AROMATHERAPY, turn.told(me).first())
        assertEquals(listOf(null, null, Status.POISON), turn.state.player.members.map { it.status })
        assertEquals(0, turn.state.player.members[1].statusTurns)
        assertEquals(listOf(StatusCured(me, Status.BURN)), turn.all<StatusCured>())
        assertEquals(Status.PARALYSIS, turn.theirs.status)
    }

    // Giving itself up

    @Test
    fun `Healing Wish waits for one that needs it, and heals it before the hazards`() {
        val state = teams(
            listOf(plain(charizard, "healing-wish"), plain(RATTATA, "splash"), plain(SNORLAX, "splash")),
            listOf(plain(GEODUDE, "splash")),
        )
        val turn = state.play("healing-wish")
        assertEquals(Fainted(me, "healing-wish"), turn.all<Fainted>().single())
        assertEquals(setOf(me), turn.state.wishes)
        val healthy = BattleEngine.replace(turn.state, 1, Unlucky())
        assertEquals(setOf(me), healthy.state.wishes)
        assertFalse(MessageKey.WISH_GRANTED in healthy.told(me))

        val members = turn.state.player.members
        val hurt = turn.state.copy(
            player = turn.state.player.copy(members = members.take(2) + members[2].copy(hp = 9, status = Status.BURN)),
            sides = mapOf(me to SideState(hazards = mapOf(Hazard.STEALTH_ROCK to 1))),
        )
        val healed = BattleEngine.replace(hurt, 2, Unlucky())
        assertEquals(listOf(MessageKey.WISH_GRANTED), healed.told(me))
        assertEquals(null, healed.mine.status)
        assertEquals(healed.mine.stats.hp - healed.mine.stats.hp / 8, healed.mine.hp)
        assertTrue(healed.state.wishes.isEmpty())
    }

    @Test
    fun `Healing Wish fails with nobody left, and friends choose both who comes out`() {
        val alone = duel(plain(charizard, "healing-wish")).play("healing-wish")
        assertTrue(alone.failed())
        assertFalse(alone.mine.fainted)

        val friends = teams(
            listOf(plain(charizard, "healing-wish"), plain(RATTATA, "splash")),
            listOf(plain(PIDGEY, "healing-wish"), plain(RATTATA, "splash")),
            versusRules(false),
        )
        val both = BattleEngine.playVersus(
            friends, listOf(me, foe).associateWith { Action.UseMove("healing-wish") }, Unlucky(),
        ).state
        assertEquals(setOf(me, foe), both.awaiting)
        assertEquals(setOf(me, foe), both.wishes)
        val rivals = both.rival.members
        val out = BattleEngine.playVersus(
            both.copy(rival = both.rival.copy(members = listOf(rivals[0], rivals[1].copy(hp = 3)))),
            listOf(me, foe).associateWith { Action.Switch(1) }, Unlucky(),
        )
        assertEquals(listOf(MessageKey.WISH_GRANTED), out.told(foe))
        assertEquals(out.theirs.stats.hp, out.theirs.hp)
        assertEquals(setOf(me), out.state.wishes)
    }

    @Test
    fun `Memento lowers both attacks by two and its user faints`() {
        val state = teams(
            listOf(plain(charizard, "memento"), plain(RATTATA, "splash")), listOf(plain(GEODUDE, "splash", "protect")),
        )
        val turn = state.play("memento")
        assertEquals(mapOf(Stat.ATTACK to -2, Stat.SPECIAL_ATTACK to -2), turn.theirs.stages)
        assertEquals(Fainted(me, "memento"), turn.all<Fainted>().single())
        assertEquals(setOf(me), setOf(me).filter { turn.state.phase == Phase.REPLACING }.toSet())
        val clear = state.withRival { it.copy(abilityOverride = "clear-body") }.play("memento")
        assertTrue(clear.mine.fainted)
        assertEquals(0, clear.theirs.stage(Stat.ATTACK))
        assertFalse(state.play("memento", "protect").mine.fainted)
        assertEquals(Outcome.LOST, duel(plain(charizard, "memento")).play("memento").state.outcome)
        assertEquals(Outcome.WON, duel(plain(charizard, "splash"), plain(GEODUDE, "memento")).play("splash", "memento").state.outcome)
    }

    // Magnet Rise

    @Test
    fun `Magnet Rise keeps the Ground moves off for five turns`() {
        val state = duel(plain(PIKACHU, "magnet-rise", "splash"), plain(GEODUDE, "earthquake", "splash"))
        var turn = state.play("magnet-rise", "earthquake")
        assertEquals(listOf(MessageKey.MAGNET_RISE, MessageKey.NO_EFFECT), turn.told(me))
        assertTrue(turn.state.play("magnet-rise").failed())
        assertFalse(turn.mine.grounded)
        repeat(3) { turn = turn.state.play("splash") }
        val last = turn.state.play("splash", "earthquake")
        assertTrue(last.lostTo(DamageSource.MOVE).isEmpty())
        assertTrue(MessageKey.MAGNET_RISE_ENDED in last.told(me))
        assertEquals(1, last.state.play("splash", "earthquake").lostTo(DamageSource.MOVE).size)
    }

    @Test
    fun `nothing rises under Gravity, with roots or once brought down`() {
        val state = duel(plain(PIKACHU, "magnet-rise", "splash", "tackle"), plain(GEODUDE, "gravity", "smack-down", "earthquake", "splash"))
        val fallen = state.play("magnet-rise", "gravity")
        assertEquals(0, fallen.mine.levitating)
        assertTrue(MessageKey.GROUNDED in fallen.told(me))
        assertFalse(BattleEngine.allows(fallen.state.copy(rules = versusRules(false)), me, Action.UseMove("magnet-rise")))
        val shot = state.play("magnet-rise", "smack-down")
        assertEquals(0, shot.mine.levitating)
        assertTrue(shot.state.play("magnet-rise").failed())
        assertTrue(state.withPlayer { it.copy(rooted = true) }.play("magnet-rise").failed())
        val rooted = state.withPlayer { it.copy(rooted = true, levitating = 3) }.play("splash", "earthquake")
        assertEquals(1, rooted.lostTo(DamageSource.MOVE).size)
    }

    // What stays and what does not

    @Test
    fun `Baton Pass leaves the ring, the roots, the rise and the focus, but not the aim`() {
        val state = teams(
            listOf(plain(charizard, "baton-pass"), plain(RATTATA, "splash")), listOf(plain(GEODUDE, "splash")),
        ).withPlayer {
            it.copy(
                aquaRing = true, rooted = true, focused = true, laserTurns = 2, lockTurns = 2, stockpile = 2,
                lastUsed = "splash", typeOverride = listOf("water"),
            )
        }
        val next = BattleEngine.replace(state.play("baton-pass").state, 1, Unlucky()).mine
        assertTrue(next.aquaRing && next.rooted && next.focused)
        assertEquals(1, next.laserTurns)
        assertEquals(0, next.lockTurns)
        assertEquals(0, next.stockpile)
        assertEquals(listOf("normal"), next.types)
        val risen = state.player.members[1].receiving(state.player.current.copy(levitating = 3))
        assertEquals(3, risen.levitating)
    }

    @Test
    fun `a battle saved before goes on, and one with all of this comes back the same`() {
        val state = duel(plain(charizard, "splash", "mimic"))
        val old = Json.encodeToString(state)
        for (name in listOf("aquaRing", "wishes", "mimicked", "lastUsed", "levitating")) assertFalse(name in old)
        assertEquals(state, Json.decodeFromString(old))
        val full = state.withPlayer {
            it.copy(
                aquaRing = true, rooted = true, levitating = 2, focused = true, laserTurns = 1, lockTurns = 1,
                stockpile = 1, stockpileRaises = mapOf(Stat.DEFENSE to 1), lastUsed = "splash",
                mimicked = Mimicked(1, BattleMove("mimic", 3, 10)),
            )
        }.copy(wishes = setOf(foe), lastMove = "tackle")
        assertEquals(full, Json.decodeFromString(Json.encodeToString(full)))
        assertEquals(setOf(me), full.mirrored().wishes)
        val home = full.player.current.recalled()
        assertFalse(home.aquaRing || home.rooted || home.focused)
        assertEquals(listOf(0, 0, 0, 0), listOf(home.levitating, home.laserTurns, home.lockTurns, home.stockpile))
        assertEquals(BattleMove("mimic", 3, 10), home.moves[1])
    }

    // The rival

    private fun thinker(vararg moves: String, difficulty: Difficulty = Difficulty.HARD, bench: Int = 1) = teams(
        listOf(plain(GEODUDE, "tackle", "earthquake"), plain(RATTATA, "tackle")),
        List(1 + bench) { plain(PIKACHU, *moves) },
        BattleRules(OpponentKind.TRAINER, difficulty),
    )

    private fun picks(state: BattleState, random: Random = Lucky()) = (BattleAi.action(state, random) as Action.UseMove).move

    @Test
    fun `a rival never uses these when they would do nothing`() {
        val done: Map<String, (BattleState) -> BattleState> = mapOf(
            "acupressure" to { s -> s.withRival { user -> user.copy(stages = Stat.entries.associateWith { 6 }) } },
            "aqua-ring" to { s -> s.withRival { it.copy(aquaRing = true) } },
            "aromatherapy" to { s -> s },
            "heal-bell" to { s -> s },
            "belly-drum" to { s -> s.withRival { it.copy(hp = it.stats.hp / 2) } },
            "focus-energy" to { s -> s.withRival { it.copy(focused = true) } },
            "healing-wish" to { s -> s.withRival { it.copy(hp = 1) } },
            "ingrain" to { s -> s.withRival { it.copy(rooted = true) } },
            "laser-focus" to { s -> s.withRival { it.copy(laserTurns = 1) } },
            "lock-on" to { s -> s.withRival { it.copy(lockTurns = 1) } },
            "mind-reader" to { s -> s.withRival { it.copy(lockTurns = 1) } },
            "magnet-rise" to { s -> s.withRival { it.copy(levitating = 2) } },
            "memento" to { s -> s },
            "rest" to { s -> s },
            "swallow" to { s -> s.withRival { it.copy(stockpile = 2) } },
            "lunar-dance" to { s -> s.withRival { it.copy(hp = 1) } },
            "magic-coat" to { s -> s },
            "revival-blessing" to { s -> s },
            "shed-tail" to { s -> s.withRival { it.copy(substitute = 1) } },
            "snatch" to { s -> s },
            "substitute" to { s -> s.withRival { it.copy(substitute = 1) } },
            "wish" to { s -> s.copy(made = mapOf(foe to MadeWish(1, s.turn))) },
        )
        assertEquals(SELF_MOVES, done.keys)
        for ((move, set) in done) for (difficulty in listOf(Difficulty.EASY, Difficulty.HARD)) {
            val state = set(thinker(move, "pound", difficulty = difficulty))
            repeat(20) { assertEquals("pound", picks(state, Random(it)), "$move $difficulty") }
        }
        val awake = thinker("rest", "pound", difficulty = Difficulty.EASY).withRival { it.copy(hp = 1, abilityOverride = "insomnia") }
        repeat(20) { assertEquals("pound", picks(awake, Random(it))) }
        for (move in listOf("recover", "heal-pulse", "sleep-talk")) repeat(20) {
            assertEquals("pound", picks(thinker(move, "pound", difficulty = Difficulty.EASY), Random(it)), move)
        }
    }

    @Test
    fun `a rival that thinks uses each one when it is worth it`() {
        for (move in listOf("aqua-ring", "ingrain", "focus-energy", "acupressure", "magnet-rise", "belly-drum")) {
            assertEquals(move, picks(thinker(move, "pound")), move)
        }
        assertEquals("lock-on", picks(thinker("lock-on", "zap-cannon", "pound").withPlayer { it.copy(abilityOverride = null) }))
        assertEquals("pound", picks(thinker("lock-on", "pound")))
        assertEquals("aromatherapy", picks(thinker("aromatherapy", "pound").withRival { it.copy(status = Status.POISON) }))
        fun weak(vararg moves: String) = thinker(*moves).withRival { it.copy(hp = it.stats.hp / 4) }
        assertEquals("rest", picks(weak("rest", "pound")))
        assertEquals("recover", picks(weak("recover", "pound")))
        assertEquals("swallow", picks(weak("swallow", "pound").withRival { it.copy(stockpile = 2) }))
        assertEquals("memento", picks(weak("memento", "pound")))
        assertEquals("pound", picks(weak("healing-wish", "pound")))
        val bench = weak("healing-wish", "pound").let { state ->
            val members = state.rival.members
            state.copy(rival = state.rival.copy(members = listOf(members[0], members[1].copy(hp = 1))))
        }
        assertEquals("healing-wish", picks(bench))
    }
}
