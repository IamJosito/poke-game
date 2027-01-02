package dev.pokegame.battle

import dev.pokegame.items.GlobalItem
import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.RoomChanged
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.captures.NewPokemon
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val DEWGONG = 87
private const val PIDGEY = 16

class FieldMovesTest : DuelTest() {
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)
    private fun BattleState.under(weather: Weather) = copy(weather = WeatherState(weather, 5))
    private fun BattleState.on(terrain: Terrain) = copy(terrain = TerrainState(terrain, 5))
    private fun BattleState.open(vararg rooms: Room) = copy(rooms = rooms.associateWith { it.turns })
    private fun BattleState.guarded(side: SideId, vararg barriers: Barrier) =
        copy(sides = sides + (side to side(side).copy(barriers = barriers.associateWith { it.turns })))

    private fun BattleState.littered(side: SideId, vararg hazards: Hazard) =
        copy(sides = sides + (side to side(side).copy(hazards = hazards.associateWith { 1 })))

    private fun TurnResult.hits(side: SideId) = lostTo(DamageSource.MOVE).filter { it.side == side }
    private fun TurnResult.order() = all<MoveUsed>().map { it.side }
    private fun BattleState.switching(index: Int, rival: String = "splash") =
        BattleEngine.playTurn(this, Action.Switch(index), Action.UseMove(rival), Unlucky())

    private fun pair(first: NewPokemon, rival: NewPokemon = plain(SNORLAX, "splash", "tackle"), second: NewPokemon = plain(RATTATA, "splash", "tackle")) =
        teams(listOf(first, second), listOf(rival, plain(RATTATA, "splash")))

    // Trick Room

    @Test
    fun `Trick Room lets the slower one go first for five turns`() {
        var turn = duel(plain(charizard, "trick-room", "tackle"), plain(GEODUDE, "splash", "tackle")).play("trick-room", "tackle")
        // It goes after any other move
        assertEquals(listOf(foe, me), turn.order())
        assertEquals(4, turn.state.rooms[Room.TRICK_ROOM])
        assertTrue(RoomChanged(Room.TRICK_ROOM, FieldPhase.START) in turn.events)
        repeat(4) {
            turn = turn.state.play("tackle", "tackle")
            assertEquals(listOf(foe, me), turn.order(), "$it")
        }
        assertTrue(RoomChanged(Room.TRICK_ROOM, FieldPhase.END) in turn.events)
        assertEquals(listOf(me, foe), turn.state.play("tackle", "tackle").order())
    }

    @Test
    fun `Trick Room does not change priorities, nor who goes first when both are as fast, and closes when used again`() {
        val state = duel(plain(charizard, "quick-attack", "trick-room"), plain(GEODUDE, "tackle")).open(Room.TRICK_ROOM)
        assertEquals(listOf(me, foe), state.play("quick-attack", "tackle").order())
        val closed = state.play("trick-room", "tackle")
        assertTrue(RoomChanged(Room.TRICK_ROOM, FieldPhase.END) in closed.events)
        assertTrue(closed.state.rooms.isEmpty())
        val even = duel(plain(charizard, "tackle"), plain(charizard, "tackle")).open(Room.TRICK_ROOM)
        assertEquals(listOf(me, foe), even.play("tackle", "tackle", Always(0)).order())
        assertEquals(listOf(foe, me), even.play("tackle", "tackle", Always(1)).order())
    }

    @Test
    fun `Trick Room does not change the speed the moves look at`() {
        fun dealt(change: (BattleState) -> BattleState) =
            change(duel(plain(charizard, "electro-ball"))).play("electro-ball").hits(foe).sumOf { it.amount }
        val state = duel(plain(charizard, "electro-ball"), plain(SNORLAX, "splash"))
        assertEquals(
            state.play("electro-ball").hits(foe).map { it.amount },
            state.open(Room.TRICK_ROOM).play("electro-ball").hits(foe).map { it.amount },
        )
        assertEquals(dealt { it }, dealt { it.open(Room.TRICK_ROOM) })
    }

    @Test
    fun `Room Service slows its holder as the room opens, or as it comes out while it is open`() {
        val opened = duel(plain(charizard, "trick-room").holding("room-service"), plain(GEODUDE, "splash").holding("room-service"))
            .play("trick-room")
        for (one in listOf(opened.mine, opened.theirs)) {
            assertEquals(-1, one.stage(Stat.SPEED))
            assertNull(one.heldItem)
        }
        val state = pair(plain(charizard, "splash"), second = plain(RATTATA, "splash").holding("room-service"))
        assertEquals(-1, state.open(Room.TRICK_ROOM).switching(1).mine.stage(Stat.SPEED))
        val without = state.switching(1)
        assertEquals(0, without.mine.stage(Stat.SPEED))
        assertEquals("room-service", without.mine.heldItem)
        // Nor does it do anything in a Magic Room
        val stopped = state.open(Room.TRICK_ROOM, Room.MAGIC_ROOM).switching(1)
        assertEquals("room-service", stopped.mine.heldItem)
    }

    // Sticky Web

    @Test
    fun `Sticky Web slows whoever comes out with its feet on the ground`() {
        val laid = pair(plain(charizard, "sticky-web")).play("sticky-web")
        assertEquals(mapOf(Hazard.STICKY_WEB to 1), laid.state.side(foe).hazards)
        assertTrue(laid.state.play("sticky-web").failed())
        fun enters(second: NewPokemon, change: (BattleState) -> BattleState = { it }) =
            change(pair(plain(charizard, "splash"), second = second).littered(me, Hazard.STICKY_WEB)).switching(1)
        val caught = enters(plain(RATTATA, "splash"))
        val at = caught.events.indexOf(HazardChanged(me, Hazard.STICKY_WEB, HazardPhase.STEPPED, 1))
        assertEquals(StatChanged(me, Stat.SPEED, -1, -1), caught.events[at + 1])
        // It is still there for the next one
        assertEquals(1, caught.state.side(me).hazards[Hazard.STICKY_WEB])
        for (free in listOf(plain(PIDGEY, "splash"), able("levitate", RATTATA, "splash"), plain(RATTATA, "splash").holding("heavy-duty-boots"))) {
            val turn = enters(free)
            assertEquals(0, turn.mine.stage(Stat.SPEED))
            assertTrue(turn.all<HazardChanged>().isEmpty())
        }
        assertEquals(-1, enters(plain(PIDGEY, "splash")) { it.open(Room.GRAVITY) }.mine.stage(Stat.SPEED))
    }

    @Test
    fun `what keeps the stats from falling also works against a web, whatever the one in front has`() {
        fun enters(ability: String, front: String = NO_ABILITY, vararg barriers: Barrier) =
            pair(plain(charizard, "splash"), able(front, SNORLAX, "splash"), able(ability, RATTATA, "splash"))
                .littered(me, Hazard.STICKY_WEB).let { if (barriers.isEmpty()) it else it.guarded(me, *barriers) }
                .let { it.copy(sides = it.sides + (me to it.side(me).copy(hazards = mapOf(Hazard.STICKY_WEB to 1)))) }
                .switching(1).mine
        assertEquals(0, enters("clear-body").stage(Stat.SPEED))
        assertEquals(0, enters("clear-body", "mold-breaker").stage(Stat.SPEED))
        assertEquals(0, enters(NO_ABILITY, "infiltrator", Barrier.MIST).stage(Stat.SPEED))
        assertEquals(2, enters("defiant").stage(Stat.ATTACK))
        assertEquals(-2, enters("simple").stage(Stat.SPEED))
    }

    @Test
    fun `Magic Coat gives a web back, and Rapid Spin takes it away`() {
        val coated = pair(plain(charizard, "sticky-web"), plain(SNORLAX, "magic-coat")).play("sticky-web", "magic-coat")
        assertEquals(1, coated.state.side(me).hazards[Hazard.STICKY_WEB])
        assertTrue(coated.state.side(foe).hazards.isEmpty())
        val spun = pair(plain(charizard, "rapid-spin")).littered(me, Hazard.STICKY_WEB).play("rapid-spin")
        assertTrue(spun.state.side(me).hazards.isEmpty())
    }

    // Aurora Veil

    @Test
    fun `Aurora Veil needs snow or hail, and halves both kinds of hits`() {
        fun raised(weather: Weather?, ability: String = NO_ABILITY) =
            duel(plain(charizard, "aurora-veil"), able(ability, SNORLAX, "splash")).let { if (weather == null) it else it.under(weather) }
                .play("aurora-veil")
        for (weather in listOf(Weather.SNOW, Weather.HAIL)) {
            assertEquals(4, raised(weather).state.side(me).barriers[Barrier.AURORA_VEIL])
        }
        for (failing in listOf(raised(null), raised(Weather.RAIN), raised(Weather.SNOW, "cloud-nine"))) {
            assertTrue(failing.failed())
            assertTrue(failing.state.side(me).barriers.isEmpty())
        }
        fun taken(move: String, ability: String, random: Random, vararg barriers: Barrier) =
            duel(plain(SNORLAX, "splash"), able(ability, charizard, move)).guarded(me, *barriers).play("splash", move, random)
        for (move in listOf("strength", "swift")) {
            val whole = taken(move, NO_ABILITY, Unlucky()).hits(me).single().amount
            val veiled = taken(move, NO_ABILITY, Unlucky(), Barrier.AURORA_VEIL)
            assertEquals(whole / 2, veiled.hits(me).single().amount)
            assertTrue(BarrierChanged(me, Barrier.AURORA_VEIL, BarrierPhase.HOLD) in veiled.events)
            // It adds nothing to the other two
            val both = taken(move, NO_ABILITY, Unlucky(), Barrier.AURORA_VEIL, Barrier.REFLECT, Barrier.LIGHT_SCREEN)
            assertEquals(whole / 2, both.hits(me).single().amount)
            assertEquals(whole, taken(move, "infiltrator", Unlucky(), Barrier.AURORA_VEIL).hits(me).single().amount)
            assertEquals(
                taken(move, NO_ABILITY, Lucky()).hits(me).single().amount,
                taken(move, NO_ABILITY, Lucky(), Barrier.AURORA_VEIL).hits(me).single().amount,
            )
        }
    }

    @Test
    fun `Light Clay makes the veil last eight turns, which is not told to who has not seen it`() {
        fun raised(rules: BattleRules) = teams(
            listOf(plain(SNORLAX, "splash")),
            listOf(plain(charizard, "aurora-veil").holding("light-clay")),
            rules,
        ).under(Weather.SNOW)
        val versus = BattleEngine.playVersus(
            raised(versusRules(experience = false)),
            mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("aurora-veil")),
            Unlucky(),
        ).state
        assertEquals(7, versus.side(foe).barriers[Barrier.AURORA_VEIL])
        assertEquals(mapOf(Barrier.AURORA_VEIL to 4), versus.viewFor(me).rival.barriers)
        // Its own side knows what it holds: the turns there are
        assertEquals(mapOf(Barrier.AURORA_VEIL to 7), versus.viewFor(foe).player.barriers)
        assertEquals(versus, versus.mirrored().mirrored())
        assertEquals(versus, Json.decodeFromString<BattleState>(Json.encodeToString(versus)))
        val story = raised(TRAINER).play("splash", "aurora-veil").state
        assertEquals(mapOf(Barrier.AURORA_VEIL to 4), story.rival.toResponse(story, foe).barriers)
        // Without the clay there is nothing to hide
        val usual = duel(plain(SNORLAX, "splash"), plain(charizard, "reflect")).play("splash", "reflect").state
        assertTrue(usual.side(foe).extended.isEmpty())
        assertEquals(mapOf(Barrier.REFLECT to 4), usual.rival.toResponse(usual, foe).barriers)
    }

    @Test
    fun `Brick Break takes the veil down with the other screens`() {
        val state = duel(plain(charizard, "brick-break"), plain(SNORLAX, "splash"))
            .guarded(foe, Barrier.REFLECT, Barrier.LIGHT_SCREEN, Barrier.AURORA_VEIL, Barrier.SAFEGUARD)
        val turn = state.play("brick-break")
        assertEquals(setOf(Barrier.SAFEGUARD), turn.state.side(foe).barriers.keys)
        assertEquals(3, turn.all<BarrierChanged>().count { it.phase == BarrierPhase.BROKEN })
    }

    // Lucky Chant

    @Test
    fun `Lucky Chant keeps the hits from being critical`() {
        val state = duel(plain(SNORLAX, "lucky-chant", "splash"), plain(charizard, "splash", "tackle", "storm-throw"))
        assertEquals(1, state.play("splash", "tackle", Lucky()).all<Critical>().size)
        val chanted = state.play("lucky-chant", "splash")
        assertEquals(4, chanted.state.side(me).barriers[Barrier.LUCKY_CHANT])
        for (move in listOf("tackle", "storm-throw")) {
            assertTrue(chanted.state.play("splash", move, Lucky()).all<Critical>().isEmpty(), move)
        }
        assertTrue(chanted.state.play("lucky-chant").failed())
    }

    // Defog

    @Test
    fun `Defog lowers the evasion, takes the barriers of the target and the hazards and the terrain of both`() {
        val all = arrayOf(Barrier.REFLECT, Barrier.LIGHT_SCREEN, Barrier.AURORA_VEIL, Barrier.SAFEGUARD, Barrier.TAILWIND, Barrier.LUCKY_CHANT)
        val state = duel(plain(charizard, "defog"), plain(SNORLAX, "splash")).guarded(me, *all).guarded(foe, *all).on(Terrain.MISTY).let {
            val hazards = Hazard.entries.associateWith { 1 }
            it.copy(sides = it.sides.mapValues { (_, side) -> side.copy(hazards = hazards) })
        }
        val turn = state.play("defog")
        assertEquals(-1, turn.theirs.stage(Stat.EVASION))
        assertEquals(setOf(Barrier.TAILWIND, Barrier.LUCKY_CHANT), turn.state.side(foe).barriers.keys)
        assertEquals(all.toSet(), turn.state.side(me).barriers.keys)
        assertTrue(SideId.entries.all { turn.state.side(it).hazards.isEmpty() })
        assertEquals(2 * Hazard.entries.size, turn.all<HazardChanged>().count { it.phase == HazardPhase.BLOWN })
        assertNull(turn.state.terrain)
    }

    @Test
    fun `Defog is stopped by Protect, but by neither a Substitute nor Mist, and Magic Coat gives it back`() {
        val state = duel(plain(charizard, "defog"), plain(SNORLAX, "splash", "protect", "magic-coat")).littered(foe, Hazard.SPIKES)
        val guarded = state.play("defog", "protect")
        assertEquals(setOf(Hazard.SPIKES), guarded.state.side(foe).hazards.keys)
        val covered = state.withRival { it.copy(substitute = 20) }.play("defog")
        assertEquals(0, covered.theirs.stage(Stat.EVASION))
        assertTrue(covered.state.side(foe).hazards.isEmpty())
        val misty = state.guarded(foe, Barrier.MIST).play("defog")
        assertEquals(0, misty.theirs.stage(Stat.EVASION))
        assertTrue(misty.state.side(foe).barriers.isEmpty())
        val back = state.play("defog", "magic-coat")
        assertEquals(-1, back.mine.stage(Stat.EVASION))
        assertTrue(back.state.side(foe).hazards.isEmpty())
        // With nothing at all to do
        assertTrue(duel(plain(charizard, "defog"), plain(SNORLAX, "splash")).withRival { it.copy(substitute = 20) }.play("defog").failed())
    }

    // Court Change

    @Test
    fun `Court Change swaps what is on both sides, with the turns and layers left`() {
        val state = pair(plain(charizard, "court-change")).let {
            it.copy(
                sides = mapOf(
                    me to SideState(mapOf(Barrier.TAILWIND to 2), mapOf(Hazard.SPIKES to 3)),
                    foe to SideState(mapOf(Barrier.REFLECT to 7), mapOf(Hazard.STICKY_WEB to 1), mapOf(Barrier.REFLECT to foe)),
                ),
            )
        }
        val turn = state.play("court-change")
        assertTrue(Message(MessageKey.COURTS_CHANGED, me) in turn.events)
        assertEquals(SideState(mapOf(Barrier.REFLECT to 6), mapOf(Hazard.STICKY_WEB to 1), mapOf(Barrier.REFLECT to foe)), turn.state.side(me))
        assertEquals(SideState(mapOf(Barrier.TAILWIND to 1), mapOf(Hazard.SPIKES to 3)), turn.state.side(foe))
        // The turns still give away nothing, wherever the barrier is
        assertEquals(mapOf(Barrier.REFLECT to 3), turn.state.player.toResponse(turn.state, me).barriers)
        assertTrue(pair(plain(charizard, "court-change")).play("court-change").failed())
    }

    // Fairy Lock

    @Test
    fun `nobody leaves in the turn after a Fairy Lock, but for the Ghosts and the Shed Shells`() {
        val locked = pair(plain(charizard, "fairy-lock", "splash")).play("fairy-lock")
        assertTrue(SideId.entries.all { locked.state.trapped(it) })
        assertTrue(locked.state.player.toResponse(locked.state, me).members.first().trapped)
        val after = locked.state.play("splash")
        assertTrue(SideId.entries.none { after.state.trapped(it) })
        assertTrue(locked.state.play("fairy-lock").failed())
        assertFalse(pair(plain(GASTLY, "splash")).open(Room.FAIRY_LOCK).trapped(me))
        assertFalse(pair(plain(SNORLAX, "splash").holding("shed-shell")).open(Room.FAIRY_LOCK).trapped(me))
        val wild = teams(listOf(plain(SNORLAX, "splash")), listOf(plain(RATTATA, "splash")), BattleRules(OpponentKind.WILD, canFlee = true))
        assertFalse(wild.fleeBlocked())
        assertTrue(wild.open(Room.FAIRY_LOCK).fleeBlocked())
        val versus = teams(listOf(plain(SNORLAX, "splash"), plain(RATTATA)), listOf(plain(RATTATA, "splash")), versusRules(false)).open(Room.FAIRY_LOCK)
        assertFalse(BattleEngine.allows(versus, me, Action.Switch(1)))
        assertEquals(mapOf(Room.FAIRY_LOCK to 2), versus.viewFor(foe).rooms)
    }

    // Weather, terrains and what weakens a type

    @Test
    fun `hail hurts everybody but the Ice types and those with something against it, and toughens nobody`() {
        val hail = duel(plain(charizard, "hail"), plain(DEWGONG, "splash")).play("hail")
        assertEquals(WeatherState(Weather.HAIL, 4), hail.state.weather)
        assertEquals(hail.mine.stats.hp / 16, hail.lostTo(DamageSource.HAIL).single { it.side == me }.amount)
        assertTrue(hail.lostTo(DamageSource.HAIL).none { it.side == foe })
        assertTrue(hail.state.play("hail").failed())
        fun safe(one: NewPokemon) = duel(one, plain(DEWGONG, "splash")).under(Weather.HAIL).play("splash").lostTo(DamageSource.HAIL).isEmpty()
        for (ability in listOf("ice-body", "snow-cloak", "overcoat", "magic-guard")) assertTrue(safe(able(ability, SNORLAX, "splash")), ability)
        assertTrue(safe(plain(SNORLAX, "splash").holding("safety-goggles")))
        assertFalse(safe(plain(SNORLAX, "splash")))
        fun dealt(weather: Weather?) = duel(plain(charizard, "strength"), plain(DEWGONG, "splash")).let { if (weather == null) it else it.under(weather) }
            .play("strength").hits(foe).single().amount
        assertEquals(dealt(null), dealt(Weather.HAIL))
        assertTrue(dealt(Weather.SNOW) < dealt(null))
    }

    @Test
    fun `hail is as good as snow for the moves, abilities and items that live off it`() {
        fun state(move: String, ability: String = NO_ABILITY) = duel(able(ability, SNORLAX, move), plain(SQUIRTLE, "splash", "tackle")).under(Weather.HAIL)
        assertTrue(state("blizzard").play("blizzard").hits(foe).isNotEmpty())
        assertTrue(state("weather-ball").play("weather-ball").all<Effectiveness>().single().multiplier < 1)
        val fed = state("splash", "ice-body").withPlayer { it.copy(hp = 100) }.play("splash")
        assertEquals(100 + fed.mine.stats.hp / 16, fed.mine.hp)
        val tackle = dev.pokegame.pokedex.Pokedex.move("tackle")
        assertEquals(80, state("splash", "snow-cloak").run { hitChance(tackle, rival.current, player.current, conditions()) })
        val healed = state("moonlight").withPlayer { it.copy(hp = 1) }.play("moonlight")
        assertEquals(healed.mine.stats.hp / 4, healed.all<BattleEvent.Heal>().single().amount)
        assertEquals(7, duel(plain(SNORLAX, "hail").holding("icy-rock")).play("hail").state.weather?.turns)
        assertEquals(8, Json.decodeFromString<BattleState>(Json.encodeToString(state("splash"))).run { Weather.entries.size })
    }

    @Test
    fun `Misty Terrain keeps the statuses off those on the ground and halves the Dragon moves`() {
        val state = duel(plain(charizard, "misty-terrain", "will-o-wisp", "dragon-breath", "confuse-ray"), plain(SNORLAX, "splash", "thunder-wave"))
        val misty = state.play("misty-terrain", "thunder-wave", Always(50))
        assertEquals(TerrainState(Terrain.MISTY, 4), misty.state.terrain)
        // Charizard is in the air
        assertEquals(Status.PARALYSIS, misty.mine.status)
        for (move in listOf("will-o-wisp", "confuse-ray")) {
            val turn = state.on(Terrain.MISTY).play(move)
            assertTrue(turn.all<StatusApplied>().isEmpty(), move)
        }
        fun dealt(at: BattleState) = at.play("dragon-breath").hits(foe).single().amount
        assertEquals(dealt(state) / 2, dealt(state.on(Terrain.MISTY)))
        assertTrue(misty.state.withPlayer { it.copy(status = null) }.play("misty-terrain").failed())
        val seeded = duel(plain(charizard, "misty-terrain"), plain(SNORLAX, "splash").holding("misty-seed")).play("misty-terrain")
        assertEquals(1, seeded.theirs.stage(Stat.SPECIAL_DEFENSE))
    }

    @Test
    fun `Psychic Terrain protects those on the ground from priority and strengthens the Psychic moves`() {
        val state = duel(plain(SNORLAX, "psychic-terrain", "quick-attack", "psychic"), plain(SQUIRTLE, "splash", "quick-attack"))
        val set = state.play("psychic-terrain")
        assertEquals(TerrainState(Terrain.PSYCHIC, 4), set.state.terrain)
        assertTrue(set.state.play("quick-attack").failed())
        assertTrue(set.state.play("quick-attack", "quick-attack").failed(foe))
        val airborne = duel(plain(SNORLAX, "quick-attack"), plain(PIDGEY, "splash")).on(Terrain.PSYCHIC).play("quick-attack")
        assertEquals(1, airborne.hits(foe).size)
        fun dealt(at: BattleState) = at.play("psychic").hits(foe).single().amount
        assertTrue(dealt(set.state) > dealt(state))
        assertEquals(7, duel(plain(SNORLAX, "psychic-terrain").holding("terrain-extender")).play("psychic-terrain").state.terrain?.turns)
    }

    @Test
    fun `Mud Sport and Water Sport leave the Electric and the Fire moves at a third for five turns`() {
        for ((sport, move, other) in listOf(Triple("mud-sport", "thunder-shock", "ember"), Triple("water-sport", "ember", "thunder-shock"))) {
            val state = duel(plain(charizard, sport, "splash"), plain(SNORLAX, "splash", move, other))
                .withPlayer { it.copy(stats = it.stats.copy(hp = 900), hp = 900) }.withRival { it.copy(stats = it.stats.copy(specialAttack = 900)) }
            fun BattleState.taken(attack: String) = play("splash", attack).hits(me).single().amount
            var played = state.play(sport)
            assertTrue(played.state.taken(move) in state.taken(move) * 32 / 100..state.taken(move) * 34 / 100, sport)
            assertEquals(state.taken(other), played.state.taken(other), sport)
            assertTrue(played.state.play(sport).failed(), sport)
            repeat(4) { played = played.state.play("splash") }
            assertTrue(played.state.rooms.isEmpty(), sport)
            assertEquals(state.taken(move), played.state.taken(move), sport)
        }
    }

    @Test
    fun `Ion Deluge makes the Normal moves of the turn Electric`() {
        val turn = duel(plain(charizard, "ion-deluge", "splash"), plain(SQUIRTLE, "tackle")).play("ion-deluge", "tackle")
        assertTrue(Message(MessageKey.ION_DELUGE, me) in turn.events)
        assertEquals(2.0, turn.all<Effectiveness>().single { it.side == me }.multiplier)
        assertFalse(turn.state.ionized)
        assertTrue(turn.state.play("splash", "tackle").all<Effectiveness>().isEmpty())
        // The second one in the same turn has nothing to do
        assertTrue(duel(plain(charizard, "ion-deluge"), plain(SQUIRTLE, "ion-deluge")).play("ion-deluge", "ion-deluge").failed(foe))
    }

    // Those for fun

    @Test
    fun `Happy Hour doubles the money once for a battle, also that of the coins and on top of an Amulet Coin`() {
        fun won(times: Int, coins: Int = 0, coin: Boolean = false, rules: BattleRules = TRAINER): Int {
            val fought = if (coin) rules.withGlobalItems(setOf(GlobalItem.AMULET_COIN)) else rules
            var state = teams(listOf(plain(charizard, "happy-hour", "tackle")), listOf(plain(RATTATA, "splash")), fought)
                .copy(coins = coins)
            repeat(times) { state = state.play("happy-hour").also { turn -> assertTrue(Message(MessageKey.HAPPY_HOUR, me) in turn.events) }.state }
            return state.withRival { it.copy(hp = 1) }.play("tackle").all<BattleEvent.Rewards>().single().money
        }
        val usual = won(0)
        assertEquals(usual * 2, won(1))
        assertEquals(usual * 2, won(2))
        assertEquals((usual + 100) * 2, won(1, coins = 100))
        assertEquals(usual * 4, won(1, coin = true))
        val wild = BattleRules(OpponentKind.WILD)
        assertEquals(0, won(1, rules = wild))
        assertEquals(200, won(1, coins = 100, rules = wild))
        // That of the rival pays nothing
        assertFalse(duel(plain(SNORLAX, "splash"), plain(charizard, "happy-hour")).play("splash", "happy-hour").state.happyHour)
    }

    @Test
    fun `Celebrate only says so`() {
        val state = duel(plain(charizard, "celebrate"))
        val turn = state.play("celebrate")
        assertEquals(listOf(MessageKey.CELEBRATED), turn.told(me))
        assertEquals(state.rival.current.hp, turn.theirs.hp)
        assertFalse(turn.mine.lastFailed)
    }

    // Everything they leave

    @Test
    fun `all of it survives a reload, and each friend sees it on its side`() {
        val state = teams(listOf(plain(SNORLAX, "splash")), listOf(plain(RATTATA, "splash")), versusRules(false)).copy(
            happyHour = true,
            ionized = true,
            weather = WeatherState(Weather.HAIL, 3),
            rooms = mapOf(Room.TRICK_ROOM to 3, Room.MUD_SPORT to 2, Room.WATER_SPORT to 1, Room.FAIRY_LOCK to 1),
            sides = mapOf(
                me to SideState(mapOf(Barrier.AURORA_VEIL to 6, Barrier.LUCKY_CHANT to 2), mapOf(Hazard.STICKY_WEB to 1), mapOf(Barrier.AURORA_VEIL to me)),
            ),
        )
        assertEquals(state, Json.decodeFromString<BattleState>(Json.encodeToString(state)))
        assertEquals(state, state.mirrored().mirrored())
        assertEquals(mapOf(Barrier.AURORA_VEIL to foe), state.mirrored().side(foe).extended)
        assertEquals(state.rooms, state.viewFor(foe).rooms)
        assertEquals(mapOf(Barrier.AURORA_VEIL to 6, Barrier.LUCKY_CHANT to 2), state.viewFor(me).player.barriers)
        assertEquals(mapOf(Barrier.AURORA_VEIL to 3, Barrier.LUCKY_CHANT to 2), state.viewFor(foe).rival.barriers)
        assertEquals(mapOf(Hazard.STICKY_WEB to 1), state.viewFor(foe).rival.hazards)
        val told = listOf(
            HazardChanged(me, Hazard.STICKY_WEB, HazardPhase.STEPPED, 1),
            BarrierChanged(me, Barrier.AURORA_VEIL, BarrierPhase.BROKEN),
            Message(MessageKey.INSTRUCTED, me, move = "tackle"),
        )
        assertEquals(
            listOf(
                HazardChanged(foe, Hazard.STICKY_WEB, HazardPhase.STEPPED, 1),
                BarrierChanged(foe, Barrier.AURORA_VEIL, BarrierPhase.BROKEN),
                Message(MessageKey.INSTRUCTED, foe, move = "tackle"),
            ),
            told.viewFor(foe),
        )
    }

    // What the rival does with them

    private fun choices(rival: NewPokemon, player: NewPokemon, difficulty: Difficulty, change: (BattleState) -> BattleState): Set<String> {
        val state = change(teams(listOf(player, plain(RATTATA, "splash")), listOf(rival, plain(PIDGEY, "tackle")), TRAINER.copy(difficulty = difficulty)))
        return (0..80).map { (BattleAi.action(state, Random(it)) as Action.UseMove).move }.toSet()
    }

    @Test
    fun `the rival uses them when they are worth a turn and never when they cannot work`() {
        fun wants(move: String, player: NewPokemon = plain(SNORLAX, "tackle", "splash"), rival: NewPokemon = plain(charizard, move, "tackle"), change: (BattleState) -> BattleState = { it }) =
            move in choices(rival, player, Difficulty.HARD, change)
        fun tries(move: String, player: NewPokemon = plain(SNORLAX, "tackle", "splash"), change: (BattleState) -> BattleState = { it }) =
            move in choices(plain(charizard, move, "tackle"), player, Difficulty.EASY, change)
        assertTrue(wants("trick-room", plain(charizard, "tackle"), plain(GEODUDE, "trick-room", "tackle")))
        assertFalse(wants("trick-room"))
        assertFalse(wants("trick-room", plain(charizard, "tackle"), plain(GEODUDE, "trick-room", "tackle")) { it.open(Room.TRICK_ROOM) })
        assertTrue(wants("sticky-web"))
        assertFalse(wants("sticky-web") { it.littered(me, Hazard.STICKY_WEB) })
        assertFalse(wants("sticky-web") { it.open(Room.TRICK_ROOM) })
        assertFalse(tries("aurora-veil"))
        assertTrue(wants("aurora-veil") { it.under(Weather.HAIL) })
        assertFalse(wants("aurora-veil") { it.under(Weather.SNOW).guarded(foe, Barrier.REFLECT, Barrier.LIGHT_SCREEN) })
        assertFalse(tries("defog"))
        assertTrue(wants("defog") { it.littered(foe, Hazard.SPIKES) })
        assertTrue(wants("defog") { it.guarded(me, Barrier.REFLECT) })
        assertFalse(wants("defog") { it.littered(me, Hazard.SPIKES).on(Terrain.MISTY) })
        assertFalse(tries("court-change"))
        assertTrue(wants("court-change") { it.littered(foe, Hazard.SPIKES) })
        assertFalse(tries("court-change") { it.littered(me, Hazard.SPIKES) })
        assertFalse(wants("fairy-lock"))
        assertTrue(wants("fairy-lock") { state -> state.withPlayer { it.copy(seeded = true) } })
        assertFalse(tries("fairy-lock", plain(GASTLY, "splash")))
        assertTrue(wants("hail", rival = plain(DEWGONG, "hail", "tackle")))
        assertFalse(wants("hail"))
        assertFalse(tries("hail") { it.under(Weather.HAIL) })
        assertTrue(wants("lucky-chant", plain(SNORLAX, "slash")))
        assertFalse(wants("lucky-chant"))
        assertTrue(wants("misty-terrain", plain(SNORLAX, "toxic"), plain(GEODUDE, "misty-terrain", "tackle")))
        assertFalse(wants("misty-terrain"))
        assertTrue(wants("psychic-terrain", rival = plain(SQUIRTLE, "psychic-terrain", "psychic")))
        assertFalse(tries("psychic-terrain") { it.on(Terrain.PSYCHIC) })
        assertTrue(wants("mud-sport", plain(SNORLAX, "thunderbolt")))
        assertFalse(wants("mud-sport"))
        assertTrue(wants("water-sport", plain(SNORLAX, "ember"), plain(DEWGONG, "water-sport", "tackle").copy(ability = NO_ABILITY)) { state -> state.withRival { it.copy(typeOverride = listOf("ice")) } })
        assertFalse(wants("water-sport", plain(SNORLAX, "ember")))
        assertTrue(wants("ion-deluge", rival = plain(GEODUDE, "ion-deluge", "tackle")))
        assertFalse(tries("ion-deluge", plain(SNORLAX, "ember")))
        assertFalse(tries("happy-hour"))
        assertFalse(tries("celebrate"))
    }

    @Test
    fun `in a Trick Room the rival counts on going first when it is the slower one`() {
        val state = duel(plain(charizard, "tackle"), plain(GEODUDE, "me-first", "tackle"))
        val meFirst = dev.pokegame.pokedex.Pokedex.move("me-first")
        assertTrue(pointless(state, meFirst))
        assertFalse(pointless(state.open(Room.TRICK_ROOM), meFirst))
        assertTrue(state.outspeeds(me))
        assertTrue(state.open(Room.TRICK_ROOM).outspeeds(foe))
    }

    // Whole battles

    @Test
    fun `whole battles with all these moves always end`() {
        val moves = listOf(
            "aurora-veil", "court-change", "defog", "fairy-lock", "hail", "ion-deluge", "lucky-chant", "misty-terrain", "mud-sport",
            "psychic-terrain", "sticky-web", "trick-room", "water-sport", "assist", "instruct", "mirror-move", "nature-power",
            "celebrate", "happy-hour",
        )
        assertEquals(19, moves.size)
        val others = listOf("u-turn", "fly", "outrage", "protect", "metronome", "copycat", "reflect", "spikes", "baton-pass", "hyper-beam")
        val items = listOf(null, "room-service", "light-clay", "icy-rock", "terrain-extender", "misty-seed", "eject-pack", "red-card")
        repeat(300) { seed ->
            val random = Random(seed)
            fun one(id: Int) = able(listOf(NO_ABILITY, "trace", "defiant", "snow-warning").random(random), id, *(moves.shuffled(random).take(2) + others.random(random) + "tackle").toTypedArray())
                .copy(heldItem = items.random(random))
            val versus = seed % 3 == 0
            val rules = if (versus) versusRules(false) else TRAINER.copy(difficulty = Difficulty.entries.random(random))
            var state = BattleEngine.start(listOf(one(SNORLAX), one(charizard), one(BULBASAUR)), listOf(one(GASTLY), one(PIKACHU), one(DEWGONG)), rules, random).state
            var turns = 0
            while (state.phase != Phase.ENDED && turns++ < 1500) {
                state = Json.decodeFromString(Json.encodeToString(state))
                state = when {
                    versus -> BattleEngine.playVersus(state, state.awaiting.associateWith { state.randomAction(it, random) }, random).state
                    state.phase == Phase.REPLACING -> BattleEngine.replace(state, state.choices(me).random(random), random).state
                    else -> BattleEngine.playTurn(state, state.randomAction(me, random), BattleAi.action(state, random), random).state
                }
                assertTrue(SideId.entries.all { side -> state.team(side).members.all { it.hp in 0..it.stats.hp } }, "$seed")
                assertTrue(state.sides.values.all { side -> side.extended.keys.all { it in side.barriers } }, "$seed")
            }
            assertEquals(Phase.ENDED, state.phase, "$seed")
        }
    }

    @Test
    fun `a friend is told nothing that gives away the clay of a screen`() {
        val state = teams(listOf(plain(charizard, "reflect", "splash").holding("light-clay")), listOf(plain(SNORLAX, "splash")), versusRules(false))
        var turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("reflect"), foe to Action.UseMove("splash")), Unlucky())
        val seen = mutableListOf<Int?>()
        repeat(7) {
            seen += turn.state.viewFor(foe).rival.barriers[Barrier.REFLECT]
            turn = BattleEngine.playVersus(turn.state, mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("splash")), Unlucky())
        }
        // As with the weathers: the usual count, and then what goes on is seen
        assertEquals(listOf<Int?>(4, 3, 2, 1, 3, 2, 1), seen)
        assertTrue(turn.all<Item>().isEmpty())
        assertTrue(turn.all<Damage>().isEmpty())
    }
}
