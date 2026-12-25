package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.BarrierChanged
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val MAGIKARP = 129

class TacticalItemsTest : DuelTest() {
    private val wild = BattleRules(OpponentKind.WILD, canFlee = true)

    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private val TurnResult.used get() = all<Item>().map { it.item }
    private fun TurnResult.changes(side: SideId) =
        all<StatChanged>().filter { it.side == side && it.change != 0 }.map { it.stat to it.change }

    private fun TurnResult.sent(side: SideId) = all<Switched>().filter { it.side == side }.map { it.to }
    private fun BattleState.under(terrain: Terrain) = copy(terrain = TerrainState(terrain, 5))
    private fun BattleState.on(side: SideId, vararg hazards: Pair<Hazard, Int>) =
        copy(sides = mapOf(side to SideState(hazards = hazards.toMap())))

    private fun BattleState.reload(): BattleState =
        Json.decodeFromString<BattleState>(Json.encodeToString(this)).also { assertEquals(this, it) }

    private fun BattleState.replace(index: Int, random: Random = Unlucky()) = BattleEngine.replace(this, index, random)

    /** Snorlax with [item] against Charizard, each with a Snorlax and a Geodude behind */
    private fun trio(own: NewPokemon, other: NewPokemon, rules: BattleRules = TRAINER) = BattleEngine.start(
        listOf(own, plain(SNORLAX, "splash", "tackle"), plain(GEODUDE, "splash")),
        listOf(other, plain(SNORLAX, "splash", "tackle"), plain(GEODUDE, "splash")),
        rules,
        Unlucky(),
    )

    @Test
    fun `the 27 items are in the catalog, and one that is not needed changes nothing`() {
        assertEquals(27, TACTICAL_ITEMS.size)
        TACTICAL_ITEMS.keys.forEach { assertTrue(HeldItemCatalog.isObject(it), it) }
        fun turn(item: String?) =
            duel(plain(SNORLAX, "tackle").holding(item), plain(charizard, "tackle")).play("tackle", "tackle", Random(7))
        val plain = turn(null)
        TACTICAL_ITEMS.keys.forEach {
            assertEquals(plain.events, turn(it).events, it)
            assertFalse(turn(it).mine.itemSeen, it)
        }
    }

    @Test
    fun `each rock makes its own weather last 8 turns, set by a move or by an ability`() {
        val moves = listOf(
            Triple("damp-rock", "rain-dance", "drizzle"),
            Triple("heat-rock", "sunny-day", "drought"),
            Triple("smooth-rock", "sandstorm", "sand-stream"),
            Triple("icy-rock", "snowscape", "snow-warning"),
        )
        for ((rock, move, ability) in moves) {
            for ((other, _, _) in moves) {
                val turns = if (other == rock) 8 else 5
                val used = duel(plain(SNORLAX, move).holding(other)).play(move)
                assertEquals(turns, used.all<BattleEvent.WeatherChanged>().first().turns, "$other $move")
                assertEquals(emptyList(), used.used)
                assertFalse(used.mine.itemSeen)
                assertEquals(turns, duel(able(ability, SNORLAX, "splash").holding(other)).weather?.turns, "$other $ability")
            }
        }
        // That of the other side does nothing
        assertEquals(5, duel(plain(SNORLAX, "rain-dance"), plain(GEODUDE, "splash").holding("damp-rock")).play("rain-dance").all<BattleEvent.WeatherChanged>().first().turns)
        assertNull(duel(able("primordial-sea", SNORLAX, "splash").holding("damp-rock")).weather?.turns)
    }

    @Test
    fun `the rain of a Damp Rock ends with the eighth turn`() {
        var state = duel(plain(SNORLAX, "rain-dance", "splash").holding("damp-rock"))
        val last = (1..8).map { turn ->
            state.play(if (turn == 1) "rain-dance" else "splash").also { state = it.state }.state.weather?.turns
        }
        assertEquals(listOf(7, 6, 5, 4, 3, 2, 1, null), last)
    }

    @Test
    fun `Terrain Extender makes any terrain last 8 turns`() {
        fun set(item: String?) = duel(plain(SNORLAX, "electric-terrain").holding(item)).play("electric-terrain")
        assertEquals(7, set("terrain-extender").state.terrain?.turns)
        assertEquals(4, set(null).state.terrain?.turns)
        assertFalse(set("terrain-extender").mine.itemSeen)
        for (ability in listOf("electric-surge", "grassy-surge", "misty-surge", "psychic-surge")) {
            assertEquals(8, duel(able(ability, SNORLAX, "splash").holding("terrain-extender")).terrain?.turns, ability)
        }
    }

    @Test
    fun `Light Clay makes the screens last 8 turns and no other barrier`() {
        fun turns(move: String, item: String?): Int {
            var result = duel(plain(SNORLAX, move, "splash").holding(item)).play(move)
            var turns = 1
            while (result.all<BarrierChanged>().none { it.phase == BarrierPhase.END }) {
                result = result.state.play("splash")
                turns++
            }
            return turns
        }
        for (move in listOf("reflect", "light-screen")) {
            assertEquals(8, turns(move, "light-clay"), move)
            assertEquals(5, turns(move, null), move)
        }
        assertEquals(5, turns("safeguard", "light-clay"))
        assertEquals(5, turns("mist", "light-clay"))
        assertEquals(4, turns("tailwind", "light-clay"))
        assertFalse(duel(plain(SNORLAX, "reflect").holding("light-clay")).play("reflect").mine.itemSeen)
    }

    @Test
    fun `each seed is spent on its own terrain, as it starts or as its holder comes out`() {
        val seeds = listOf(
            Triple("electric-seed", Terrain.ELECTRIC, Stat.DEFENSE),
            Triple("grassy-seed", Terrain.GRASSY, Stat.DEFENSE),
            Triple("misty-seed", Terrain.MISTY, Stat.SPECIAL_DEFENSE),
            Triple("psychic-seed", Terrain.PSYCHIC, Stat.SPECIAL_DEFENSE),
        )
        for ((seed, terrain, stat) in seeds) {
            for ((_, other, _) in seeds) {
                val state = teams(listOf(plain(charizard, "splash"), plain(SNORLAX, "splash").holding(seed)), listOf(plain(GEODUDE, "splash")))
                val turn = BattleEngine.playTurn(state.under(other), Action.Switch(1), Action.UseMove("splash"), Unlucky())
                assertEquals(if (other == terrain) listOf(stat to 1) else emptyList(), turn.changes(me), "$seed $other")
                assertEquals(if (other == terrain) seed else null, turn.mine.spentItem)
            }
        }
        // The one of the other side is good too, and at the start of the battle
        val used = duel(plain(charizard, "electric-terrain"), plain(GEODUDE, "splash").holding("electric-seed")).play("electric-terrain")
        assertEquals(listOf(Stat.DEFENSE to 1), used.changes(foe))
        val surge = duel(able("psychic-surge", SNORLAX, "splash").holding("psychic-seed"))
        assertEquals(1, surge.player.current.stage(Stat.SPECIAL_DEFENSE))
        // Not wasted
        val full = duel(plain(SNORLAX, "electric-terrain").holding("electric-seed"))
            .withPlayer { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.play("electric-terrain")
        assertEquals("electric-seed", full.mine.heldItem)
    }

    @Test
    fun `Room Service lowers the Speed of its holder when Trick Room calls it`() {
        fun served(state: BattleState) = BattleTurn(state, Unlucky()).also { turn -> SideId.entries.forEach { turn.serveRoom(it) } }
        val turn = served(duel(plain(SNORLAX, "splash").holding("room-service")))
        assertEquals(listOf(Item(me, SNORLAX, "room-service", true), StatChanged(me, Stat.SPEED, -1, -1)), turn.events)
        assertEquals("room-service", turn.active(me).spentItem)
        val slowest = duel(plain(SNORLAX, "splash").holding("room-service")).withPlayer { it.copy(stages = mapOf(Stat.SPEED to -6)) }
        assertEquals(emptyList(), served(slowest).events)
        assertEquals(emptyList(), served(duel(plain(SNORLAX, "splash"))).events)
    }

    @Test
    fun `the four items that answer to a type raise their stat with a hit of it, once`() {
        val items = listOf(
            Triple("absorb-bulb", "surf", Stat.SPECIAL_ATTACK),
            Triple("luminous-moss", "surf", Stat.SPECIAL_DEFENSE),
            Triple("cell-battery", "thunder-shock", Stat.ATTACK),
            Triple("snowball", "ice-beam", Stat.ATTACK),
        )
        val moves = arrayOf("surf", "thunder-shock", "ice-beam", "rain-dance")
        for ((item, type, stat) in items) {
            val state = duel(plain(SNORLAX, "splash").holding(item), plain(charizard, *moves))
            for (move in moves) {
                val hit = state.play("splash", move)
                assertEquals(if (move == type) listOf(stat to 1) else emptyList(), hit.changes(me), "$item $move")
                assertEquals(if (move == type) null else item, hit.mine.heldItem)
            }
            val hit = state.play("splash", type)
            assertTrue(hit.events.indexOfFirst { it is Damage } < hit.events.indexOfFirst { it is Item })
            assertEquals(emptyList(), hit.state.play("splash", type).used)
            assertEquals(emptyList(), state.withPlayer { it.copy(stages = mapOf(stat to 6)) }.play("splash", type).used)
            assertEquals(emptyList(), state.withPlayer { it.copy(hp = 1) }.play("splash", type).used)
        }
        val absorbed = duel(able("water-absorb", SNORLAX, "splash").holding("absorb-bulb"), plain(charizard, "surf"))
        assertEquals(emptyList(), absorbed.play("splash", "surf").used)
    }

    @Test
    fun `Adrenaline Orb answers to Intimidate, also when an ability keeps the Attack`() {
        fun met(ability: String = NO_ABILITY, item: String? = "adrenaline-orb") =
            BattleEngine.start(listOf(able(ability, SNORLAX, "splash").holding(item)), listOf(able("intimidate", GEODUDE, "splash")), TRAINER, Unlucky())
        assertEquals(listOf(Stat.ATTACK to -1, Stat.SPEED to 1), met().changes(me))
        assertEquals("adrenaline-orb", met().mine.spentItem)
        assertEquals(listOf(Stat.SPEED to 1), met("clear-body").changes(me))
        assertEquals(listOf(Stat.SPEED to 1), met("inner-focus").changes(me))
        assertEquals(listOf(Stat.ATTACK to -1), met(item = null).changes(me))
        // Any other drop does nothing
        assertEquals(emptyList(), duel(plain(SNORLAX, "splash").holding("adrenaline-orb"), plain(GEODUDE, "growl")).play("splash", "growl").used)

        fun later(stages: Map<Stat, Int>) = BattleTurn(
            duel(plain(SNORLAX, "splash").holding("adrenaline-orb"), able("intimidate", GEODUDE, "splash"))
                .withPlayer { it.copy(heldItem = "adrenaline-orb", stages = stages) },
            Unlucky(),
        ).also { it.intimidate(foe) }.events.filterIsInstance<Item>()
        assertEquals(1, later(mapOf(Stat.ATTACK to -5)).size)
        assertEquals(emptyList(), later(mapOf(Stat.ATTACK to -6)))
        assertEquals(emptyList(), later(mapOf(Stat.SPEED to 6)))
    }

    @Test
    fun `Throat Spray raises the Special Attack after a move of sound that works`() {
        fun with(move: String, ability: String = NO_ABILITY, rival: String = NO_ABILITY) =
            duel(able(ability, SNORLAX, move).holding("throat-spray"), able(rival, GEODUDE, "splash")).play(move)
        for (move in listOf("hyper-voice", "growl", "howl", "perish-song")) {
            assertEquals(1, with(move).mine.stage(Stat.SPECIAL_ATTACK), move)
            assertEquals("throat-spray", with(move).mine.spentItem)
        }
        assertEquals(emptyList(), with("tackle").used)
        assertEquals(emptyList(), with("hyper-voice", rival = "soundproof").used)
        assertEquals(emptyList(), with("bug-buzz", ability = "sheer-force").used)
        assertEquals(1, with("hyper-voice", ability = "sheer-force").used.size)
        val state = duel(plain(SNORLAX, "hyper-voice").holding("throat-spray"))
        assertEquals(emptyList(), state.withPlayer { it.copy(stages = mapOf(Stat.SPECIAL_ATTACK to 6)) }.play("hyper-voice").used)
        // The battle is over with it
        assertEquals(emptyList(), state.withRival { it.copy(hp = 1) }.play("hyper-voice").used)
        val more = teams(listOf(plain(charizard, "hyper-voice").holding("throat-spray")), listOf(plain(GEODUDE, "splash"), plain(SNORLAX, "splash")))
        assertEquals(listOf("throat-spray"), more.withRival { it.copy(hp = 1) }.play("hyper-voice").used)
    }

    @Test
    fun `Blunder Policy raises the Speed two stages after missing by accuracy`() {
        fun with(move: String, foes: (Combatant) -> Combatant = { it }) =
            duel(plain(charizard, move).holding("blunder-policy"), plain(SNORLAX, "dig", "protect", "splash")).withRival(foes)
        val missed = with("zap-cannon").play("zap-cannon", random = Always(60))
        assertEquals(listOf(Stat.SPEED to 2), missed.changes(me))
        assertTrue(missed.events.indexOfFirst { it is Missed } < missed.events.indexOfFirst { it is Item })
        assertEquals("blunder-policy", missed.mine.spentItem)
        assertEquals(emptyList(), with("zap-cannon").play("zap-cannon", random = Always(40)).used)
        assertEquals(listOf(Stat.SPEED to 2), with("screech").play("screech", random = Always(90)).changes(me))

        val out = with("fissure").play("fissure", random = Always(99))
        assertEquals(1, out.all<Missed>().size)
        assertEquals(emptyList(), out.used)
        val hidden = with("surf") { it.copy(lock = Lock(LockKind.CHARGE, "dig")) }.play("surf")
        assertEquals(1, hidden.all<Missed>().size)
        assertEquals(emptyList(), hidden.used)
        assertEquals(emptyList(), with("zap-cannon").play("zap-cannon", "protect", Always(60)).used)
        val fast = with("zap-cannon").withPlayer { it.copy(stages = mapOf(Stat.SPEED to 6)) }
        assertEquals(emptyList(), fast.play("zap-cannon", random = Always(60)).used)
    }

    @Test
    fun `Mirror Herb copies once what the other one raises, as far as it can`() {
        fun facing(vararg moves: String, item: String? = null) =
            duel(plain(SNORLAX, "splash", "swagger").holding("mirror-herb"), plain(charizard, *moves).holding(item))
        val growth = facing("growth").play("splash", "growth")
        assertEquals(listOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1), growth.changes(me))
        assertEquals(1, growth.all<Item>().size)
        assertEquals(emptyList(), growth.state.play("splash", "growth").changes(me))

        // What it raises on the other side counts as well, and what falls does not
        assertEquals(listOf(Stat.ATTACK to 2), facing("splash").play("swagger", "splash", Always(0)).changes(me))
        assertEquals(emptyList(), facing("close-combat").play("splash", "close-combat").used)

        val limited = facing("growth").withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.play("splash", "growth")
        assertEquals(listOf(Stat.SPECIAL_ATTACK to 1), limited.changes(me))
        val full = facing("swords-dance").withPlayer { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.play("splash", "swords-dance")
        assertEquals("mirror-herb", full.mine.heldItem)

        // Copying does not set off that of the other one
        val both = facing("swords-dance", item = "mirror-herb").play("splash", "swords-dance")
        assertEquals(listOf(Item(me, SNORLAX, "mirror-herb", true)), both.all<Item>())
        assertEquals(2, both.theirs.stage(Stat.ATTACK))
    }

    @Test
    fun `Mirror Herb copies what an ability raises as the battle starts`() {
        val start = BattleEngine.start(listOf(plain(SNORLAX, "splash").holding("mirror-herb")), listOf(able("download", GEODUDE, "splash")), TRAINER, Unlucky())
        assertEquals(start.changes(foe), start.changes(me))
        assertEquals("mirror-herb", start.mine.spentItem)
    }

    @Test
    fun `Eject Button makes the player choose who comes out, and what it was going to do is lost`() {
        val state = trio(plain(SNORLAX, "tackle").holding("eject-button"), plain(charizard, "tackle")).state
        val hit = state.play("tackle", "tackle")
        assertEquals(Phase.REPLACING, hit.state.phase)
        assertEquals(listOf(Item(me, SNORLAX, "eject-button", true)), hit.all<Item>())
        assertEquals(listOf(foe), hit.all<MoveUsed>().map { it.side })
        assertEquals(emptyList(), hit.sent(me))
        assertTrue(hit.mine.hp in 1 until hit.mine.stats.hp)

        // The one that comes out goes through the end of the turn, also after a reload
        val saved = hit.state.reload().let { it.copy(player = it.player.copy(members = it.player.members.map { one -> one.copy(status = one.status ?: Status.POISON) })) }
        val replaced = saved.on(me, Hazard.STEALTH_ROCK to 1).replace(2)
        assertEquals(listOf(2), replaced.sent(me))
        assertEquals(listOf(DamageSource.STEALTH_ROCK, DamageSource.POISON), replaced.all<Damage>().map { it.source })
        assertEquals(emptyList(), replaced.all<MoveUsed>())
        assertEquals(Phase.CHOOSING, replaced.state.phase)
        assertEquals("eject-button", replaced.state.player.members[0].spentItem)
        assertNull(replaced.state.player.members[0].heldItem)
        assertEquals(state.turn + 1, replaced.state.turn)
    }

    @Test
    fun `Eject Button does nothing without a hit, somebody else or an additional effect left`() {
        val holder = plain(SNORLAX, "splash").holding("eject-button")
        fun with(move: String, ability: String = NO_ABILITY, random: Random = Unlucky()) =
            trio(holder, able(ability, charizard, move)).state.play("splash", move, random)
        assertEquals(listOf("eject-button"), with("tackle").used)
        assertEquals(emptyList(), with("growl").used)
        assertEquals(emptyList(), with("ice-beam", "sheer-force").used)
        // Dragged out by the move itself
        val dragged = with("dragon-tail", random = Always(0))
        assertEquals(emptyList(), dragged.used)
        assertEquals(1, dragged.sent(me).size)

        val alone = duel(holder, plain(charizard, "tackle")).play("splash", "tackle")
        assertEquals(emptyList(), alone.used)
        assertEquals("eject-button", alone.mine.heldItem)
        val fallen = trio(holder, plain(charizard, "tackle")).state.withPlayer { it.copy(hp = 1) }.play("splash", "tackle")
        assertEquals(emptyList(), fallen.used)

        var foreseen = trio(holder, plain(charizard, "future-sight", "splash")).state.play("splash", "future-sight")
        repeat(2) { foreseen = foreseen.state.play("splash", "splash") }
        assertEquals(1, foreseen.lostTo(DamageSource.MOVE).size)
        assertEquals(emptyList(), foreseen.used)
    }

    @Test
    fun `against a wild Pokemon the button of the player works, and that of the wild one does not`() {
        val own = BattleEngine.start(
            listOf(plain(SNORLAX, "tackle").holding("eject-button"), plain(GEODUDE, "splash")),
            listOf(plain(charizard, "tackle").holding("eject-button")),
            wild,
            Unlucky(),
        ).state
        val hit = own.play("tackle", "tackle")
        assertEquals(listOf(me), hit.all<Item>().map { it.side })
        assertEquals(Phase.REPLACING, hit.state.phase)
        val other = own.withPlayer { it.copy(heldItem = "red-card") }.play("tackle", "tackle")
        assertEquals(emptyList(), other.used)
        assertEquals(Phase.CHOOSING, other.state.phase)
    }

    @Test
    fun `the rival with an Eject Button sends out at once the one the AI would after a fainted one`() {
        val state = trio(plain(charizard, "tackle"), plain(SNORLAX, "tackle").holding("eject-button")).state
        val hit = state.play("tackle", "tackle")
        assertEquals(listOf(BattleAi.replacement(state)), hit.sent(foe))
        assertEquals(listOf(me), hit.all<MoveUsed>().map { it.side })
        assertEquals(Phase.CHOOSING, hit.state.phase)
        // The hazards knock out the first one, and the next one, itself again, comes out as the turn ends
        val frail = state.on(foe, Hazard.STEALTH_ROCK to 1).let {
            it.copy(rival = it.rival.copy(members = it.rival.members.mapIndexed { index, one -> if (index == 1) one.copy(hp = 1) else one }))
        }
        val trapped = frail.play("tackle", "tackle")
        assertEquals(listOf(1, 0), trapped.sent(foe))
        assertEquals(1, trapped.all<Fainted>().size)
        assertEquals(Phase.CHOOSING, trapped.state.phase)
    }

    @Test
    fun `who is chosen after an Eject Button may fall to the hazards, and another one is asked for`() {
        val hit = trio(plain(SNORLAX, "tackle").holding("eject-button"), plain(charizard, "tackle")).state
            .let { it.copy(player = it.player.copy(members = it.player.members.mapIndexed { index, one -> if (index == 1) one.copy(hp = 1) else one })) }
            .on(me, Hazard.SPIKES to 1).play("tackle", "tackle")
        val fallen = hit.state.replace(1)
        assertEquals(1, fallen.all<Fainted>().size)
        assertEquals(Phase.REPLACING, fallen.state.phase)
        val next = fallen.state.reload().replace(2)
        assertEquals(Phase.CHOOSING, next.state.phase)
        assertEquals(hit.state.turn, next.state.turn)
    }

    @Test
    fun `Eject Pack leaves when a stat falls, also because of its own move`() {
        val state = trio(plain(SNORLAX, "splash", "tackle").holding("eject-pack"), plain(charizard, "growl", "swords-dance")).state
        val scared = state.play("tackle", "growl")
        assertEquals(listOf(Stat.ATTACK to -1), scared.changes(me))
        assertEquals(listOf("eject-pack"), scared.used)
        assertEquals(Phase.REPLACING, scared.state.phase)
        assertEquals(listOf(foe), scared.all<MoveUsed>().map { it.side })
        assertEquals(emptyList(), state.play("splash", "swords-dance").used)
        // At the bottom already, and with nobody else
        assertEquals(emptyList(), state.withPlayer { it.copy(stages = mapOf(Stat.ATTACK to -6)) }.play("splash", "growl").used)
        val alone = duel(plain(SNORLAX, "splash").holding("eject-pack"), plain(charizard, "growl")).play("splash", "growl")
        assertEquals("eject-pack", alone.mine.heldItem)

        // It moves first, and the rival still has its turn against whoever comes out
        val own = trio(plain(charizard, "close-combat").holding("eject-pack"), plain(SNORLAX, "tackle")).state.play("close-combat", "tackle")
        assertEquals(listOf(me), own.all<MoveUsed>().map { it.side })
        val after = own.state.reload().replace(1)
        assertEquals(listOf(foe), after.all<MoveUsed>().map { it.side })
        assertEquals(me, after.lostTo(DamageSource.MOVE).single().side)
        assertEquals(emptyMap(), after.state.pending)
    }

    @Test
    fun `what a hit has done to who is still to move is kept while the player chooses`() {
        fun hit(rival: String) = trio(plain(charizard, "close-combat").holding("eject-pack"), plain(SNORLAX, rival)).state
            .play("close-combat", rival)
        val focus = hit("focus-punch").state.reload().replace(1)
        assertTrue(MessageKey.LOST_FOCUS in focus.told(foe))
        val countered = hit("counter")
        val lost = countered.lostTo(DamageSource.MOVE).single().amount
        val sturdy = countered.state.reload().let {
            it.copy(player = it.player.copy(members = it.player.members.map { one -> one.copy(stats = one.stats.copy(hp = 999), hp = 999) }))
        }
        assertEquals(lost * 2, sturdy.replace(1).lostTo(DamageSource.MOVE).single().amount)
        val flinched = hit("tackle").state.copy(flinched = setOf(foe)).reload().replace(1)
        assertTrue(MessageKey.FLINCHED in flinched.told(foe))
        assertEquals(emptySet(), flinched.state.flinched)
        // The one that comes out has hit nobody
        fun revenge(state: BattleState) = state.replace(1).lostTo(DamageSource.MOVE).single().amount
        val hurt = hit("revenge").state
        assertEquals(revenge(hurt.copy(struck = emptyMap())), revenge(hurt))
    }

    @Test
    fun `Eject Pack answers to an Intimidate as the battle starts, and no turn is played for it`() {
        val start = trio(plain(charizard, "splash").holding("eject-pack"), able("intimidate", SNORLAX, "splash"))
        assertEquals(Phase.REPLACING, start.state.phase)
        assertEquals(listOf("eject-pack"), start.used)
        val poisoned = start.state.reload().let { it.copy(rival = it.rival.with(it.rival.current.copy(status = Status.POISON))) }
        val replaced = poisoned.replace(1)
        assertEquals(emptyList(), replaced.all<Damage>())
        assertEquals(Phase.CHOOSING, replaced.state.phase)
        assertEquals(1, replaced.state.turn)
        assertFalse(replaced.state.turnOver)
    }

    @Test
    fun `Eject Pack answers to the Intimidate of who comes out for a fainted one, once the turn is over`() {
        val state = BattleEngine.start(
            listOf(plain(charizard, "tackle").holding("eject-pack"), plain(GEODUDE, "splash")),
            listOf(plain(GEODUDE, "splash"), able("intimidate", SNORLAX, "splash")),
            TRAINER,
            Unlucky(),
        ).state.withRival { it.copy(hp = 1) }
        val over = state.play("tackle")
        assertEquals(listOf(1), over.sent(foe))
        assertEquals(Phase.REPLACING, over.state.phase)
        val ready = over.state.reload().copy(weather = WeatherState(Weather.RAIN, 3)).replace(1)
        assertEquals(Phase.CHOOSING, ready.state.phase)
        assertEquals(3, ready.state.weather?.turns)
    }

    @Test
    fun `the Eject Pack of the rival answers to the Intimidate of who comes out`() {
        val state = teams(
            listOf(plain(charizard, "splash"), able("intimidate", GEODUDE, "splash")),
            listOf(plain(SNORLAX, "tackle").holding("eject-pack"), plain(GEODUDE, "splash")),
        )
        val turn = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("tackle"), Unlucky())
        assertEquals(listOf(1), turn.sent(foe))
        assertEquals(emptyList(), turn.all<MoveUsed>())
    }

    @Test
    fun `Red Card sends out another one at random and is spent`() {
        val state = trio(plain(SNORLAX, "tackle").holding("red-card"), plain(charizard, "tackle", "splash", "swift")).state
        for ((roll, index) in listOf(0 to 1, 1 to 2)) {
            val shown = state.play("tackle", "tackle", Always(roll))
            assertEquals(listOf(index), shown.sent(foe))
            assertEquals(listOf(Item(me, SNORLAX, "red-card", true)), shown.all<Item>())
            assertTrue(MessageKey.DRAGGED_OUT in shown.told(foe))
            // Its holder still moves, against the new one
            assertEquals(listOf(foe, me), shown.all<MoveUsed>().map { it.side })
            assertEquals("red-card", shown.mine.spentItem)
        }
        assertEquals(emptyList(), state.play("tackle", "splash").used)
        val alone = duel(plain(SNORLAX, "splash").holding("red-card"), plain(charizard, "tackle")).play("splash", "tackle")
        assertEquals("red-card", alone.mine.heldItem)

        // The one it brings out goes through the hazards, and may fall to them
        val spiked = state.on(foe, Hazard.STEALTH_ROCK to 1).let {
            it.copy(rival = it.rival.copy(members = it.rival.members.mapIndexed { place, one -> if (place > 0) one.copy(hp = 1) else one }))
        }
        val fallen = spiked.play("tackle", "tackle", Always(0))
        assertEquals(listOf(1, 0), fallen.sent(foe))
        assertEquals(1, fallen.all<Fainted>().size)
        assertEquals(Phase.CHOOSING, fallen.state.phase)
    }

    @Test
    fun `Red Card is spent for nothing on one with roots, and does not work on who has fallen`() {
        val state = trio(plain(SNORLAX, "splash").holding("red-card"), plain(charizard, "tackle", "take-down", "self-destruct")).state
        val rooted = state.withRival { it.copy(rooted = true) }.play("splash", "tackle")
        assertEquals("red-card", rooted.mine.spentItem)
        assertEquals(emptyList(), rooted.sent(foe))
        assertTrue(MessageKey.ROOTED in rooted.told(foe))
        assertEquals(emptyList(), state.withRival { it.copy(hp = 1) }.play("splash", "take-down").used)
        assertEquals(emptyList(), state.play("splash", "self-destruct").used)
    }

    @Test
    fun `the Red Card of the rival sends out one of the player without asking`() {
        val shown = trio(plain(charizard, "tackle"), plain(SNORLAX, "tackle").holding("red-card")).state.play("tackle", "tackle", Always(1))
        assertEquals(listOf(2), shown.sent(me))
        assertEquals(Phase.CHOOSING, shown.state.phase)
    }

    @Test
    fun `when both sides set something off, only one of them leaves`() {
        // The card goes before the pack of who it is shown to, which keeps it
        val card = trio(plain(charizard, "close-combat").holding("eject-pack"), plain(SNORLAX, "splash").holding("red-card")).state
            .play("close-combat", random = Always(1))
        assertEquals(listOf("red-card"), card.used)
        assertEquals("eject-pack", card.state.player.members[0].heldItem)
        assertEquals(1, card.sent(me).size)

        val button = trio(plain(charizard, "close-combat").holding("eject-pack"), plain(SNORLAX, "splash").holding("eject-button")).state.play("close-combat")
        assertEquals(listOf("eject-button"), button.used)
        assertEquals("eject-pack", button.mine.heldItem)
        assertEquals(Phase.CHOOSING, button.state.phase)

        // Two packs at once: the faster one, and what the slower one was going to do still happens
        fun scare(first: Int, second: Int) = BattleEngine.start(
            listOf(able("intimidate", first, "splash").holding("eject-pack"), plain(GEODUDE, "splash")),
            listOf(able("intimidate", second, "splash").holding("eject-pack"), plain(GEODUDE, "splash")),
            TRAINER,
            Unlucky(),
        )
        assertEquals(listOf(me), scare(charizard, SNORLAX).all<Item>().map { it.side })
        assertEquals(Phase.REPLACING, scare(charizard, SNORLAX).state.phase)
        assertEquals(listOf(foe), scare(SNORLAX, charizard).all<Item>().map { it.side })
        assertEquals(listOf(1), scare(SNORLAX, charizard).sent(foe))
    }

    @Test
    fun `a hit may set off the item of each side`() {
        val hit = duel(plain(charizard, "close-combat").holding("white-herb"), plain(SNORLAX, "splash").holding("mirror-herb")).play("close-combat")
        assertEquals(listOf("white-herb"), hit.used)
        val both = duel(plain(charizard, "zap-cannon", "howl").holding("throat-spray"), plain(SNORLAX, "splash").holding("mirror-herb")).play("howl")
        assertEquals(listOf(Item(me, charizard, "throat-spray", true), Item(foe, SNORLAX, "mirror-herb", true)), both.all<Item>())
        assertEquals(setOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1), both.changes(foe).toSet())
    }

    @Test
    fun `Shed Shell lets its holder change whatever holds it, but not flee`() {
        val team = listOf(plain(SNORLAX, "splash").holding("shed-shell"), plain(GEODUDE, "splash"))
        val held = BattleEngine.start(team, listOf(plain(charizard, "splash")), wild).state.withPlayer { it.copy(held = true, rooted = true, trapTurns = 3) }
        assertFalse(held.trapped(me))
        assertTrue(held.fleeBlocked())
        assertEquals(listOf(1), BattleEngine.playTurn(held, Action.Switch(1), Action.UseMove("splash"), Unlucky()).sent(me))
        assertTrue(held.withPlayer { it.copy(heldItem = null) }.trapped(me))
        val ability = BattleEngine.start(team, listOf(able("arena-trap", charizard, "splash")), wild).state
        assertFalse(ability.trapped(me))
        assertFalse(ability.toResponseTrapped())
        // The rival gives up on holding it once it has seen it
        assertTrue(pointless(BattleEngine.start(team, listOf(plain(charizard, "block")), TRAINER).state, Pokedex.move("block")))
    }

    private fun BattleState.toResponseTrapped() = player.toResponse(this, me).members.first().trapped

    @Test
    fun `Binding Band takes a sixth each turn and Grip Claw makes it last 7`() {
        fun trapped(item: String?, random: Random = Always(0)): List<Int> {
            val giant = duel(plain(SNORLAX, "wrap", "splash").holding(item), plain(GEODUDE, "splash"))
                .withRival { it.copy(stats = it.stats.copy(hp = 4800), hp = 4800) }
            var turn = giant.play("wrap", random = random)
            val lost = mutableListOf<Int>()
            while (MessageKey.TRAP_ENDED !in turn.told(foe)) {
                lost += turn.lostTo(DamageSource.TRAP).single().amount
                assertFalse(turn.mine.itemSeen)
                turn = turn.state.reload().play("splash", random = random)
            }
            return lost
        }
        assertEquals(List(4) { 600 }, trapped(null))
        assertEquals(List(5) { 600 }, trapped(null, Always(1)))
        assertEquals(List(4) { 800 }, trapped("binding-band"))
        assertEquals(List(7) { 600 }, trapped("grip-claw"))
        assertEquals(List(7) { 600 }, trapped("grip-claw", Always(1)))
    }

    @Test
    fun `Destiny Knot makes the one its holder falls for fall as well`() {
        fun loved(ability: String = NO_ABILITY, item: String? = "destiny-knot") = BattleTurn(
            duel(plain(SNORLAX, "splash").holding(item), able(ability, GEODUDE, "splash")),
            Unlucky(),
        ).also { it.fallInLove(me) }
        assertEquals(listOf(true, true), SideId.entries.map { loved().active(it).infatuated })
        assertEquals(listOf(Item(me, SNORLAX, "destiny-knot", false)), loved().events.filterIsInstance<Item>())
        assertEquals("destiny-knot", loved().active(me).heldItem)
        assertFalse(loved("oblivious").active(foe).infatuated)
        assertFalse(loved(item = null).active(foe).infatuated)

        // Cute Charm already makes it happen
        val charmed = duel(
            plain(SNORLAX, "tackle").copy(gender = "male").holding("destiny-knot"),
            able("cute-charm", GEODUDE, "splash").copy(gender = "female"),
        ).play("tackle", random = Always(20))
        assertTrue(charmed.events.any { it is Ability })
        assertTrue(charmed.mine.infatuated && charmed.theirs.infatuated)
    }

    @Test
    fun `Float Stone halves the weight`() {
        // Snorlax weighs 460 kg, and Magikarp 10
        fun kick(item: String?) = variedPower(
            Pokedex.move("low-kick"),
            duel(plain(charizard, "low-kick")).player.current,
            duel(plain(MAGIKARP, "splash").holding(item)).player.current,
            1,
            1,
        )
        assertEquals(40, kick(null))
        assertEquals(20, kick("float-stone"))
        fun slam(item: String?) = duel(plain(SNORLAX, "heavy-slam").holding(item), plain(charizard, "splash")).let {
            variedPower(Pokedex.move("heavy-slam"), it.player.current, it.rival.current, 1, 1)
        }
        assertEquals(120, slam(null))
        assertEquals(60, slam("float-stone"))
    }

    @Test
    fun `Full Incense is told when it changes the order, as Lagging Tail`() {
        val state = duel(plain(charizard, "tackle", "quick-attack").holding("full-incense"), plain(GEODUDE, "tackle"))
        assertEquals(Item(me, charizard, "full-incense", false), state.play("tackle", "tackle").events.first())
        assertEquals(emptyList(), state.play("quick-attack", "tackle").used)
    }

    @Test
    fun `in a battle between people each one chooses who leaves with an item, and the turn goes on`() {
        val state = trio(plain(charizard, "close-combat").holding("eject-pack"), plain(SNORLAX, "tackle").holding("eject-pack"), versusRules(false)).state
        val moves = mapOf(me to Action.UseMove("close-combat"), foe to Action.UseMove("tackle"))
        val hit = BattleEngine.playVersus(state, moves, Unlucky())
        assertEquals(setOf(me), hit.state.awaiting)
        assertEquals(hit.state, hit.state.mirrored().mirrored())
        val next = BattleEngine.playVersus(hit.state, mapOf(me to Action.Switch(1)), Unlucky())
        assertEquals(listOf(foe), next.all<MoveUsed>().map { it.side })
        assertEquals(SideId.entries.toSet(), next.state.awaiting)

        val start = trio(plain(SNORLAX, "splash").holding("eject-pack"), able("intimidate", charizard, "splash"), versusRules(false)).state
        assertEquals(setOf(me), start.awaiting)
        val begun = BattleEngine.playVersus(start, mapOf(me to Action.Switch(2)), Unlucky())
        assertEquals(1, begun.state.turn)
        assertEquals(SideId.entries.toSet(), begun.state.awaiting)
    }
}
