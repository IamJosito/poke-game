package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Critical
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.Missed
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val MACHAMP = 68
private const val MAGNEMITE = 81

/** Of the families of these items, those of the next blocks */
private val LATER = setOf(
    "binding-band", "grip-claw", "destiny-knot", "float-stone", "life-orb", "expert-belt", "choice-band",
    "choice-specs", "choice-scarf", "focus-sash", "leftovers", "assault-vest", "eviolite", "heavy-duty-boots",
    "rocky-helmet", "black-sludge", "weakness-policy", "throat-spray", "shed-shell", "blunder-policy",
)

private val HALVING = listOf(
    "iron-ball", "macho-brace", "power-weight", "power-bracer", "power-belt", "power-lens", "power-band", "power-anklet",
)

class SupportItemsTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private fun TurnResult.dealt(side: SideId = foe) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.map { it.amount }

    private val TurnResult.used get() = all<Item>().map { it.item }
    private fun ratio(with: TurnResult, without: TurnResult) = with.dealt().single() / without.dealt().single().toDouble()

    /** Whoever holds [item] is Machamp unless told, slower than Charizard and faster than Snorlax */
    private fun holder(item: String?, vararg moves: String, id: Int = MACHAMP, rival: NewPokemon = plain(SNORLAX, "splash")) =
        duel(plain(id, *moves).holding(item), rival)

    private fun chanceOf(move: String, state: BattleState, late: Boolean = false) =
        hitChance(Pokedex.move(move), state.player.current, state.rival.current, state.conditions(), late)

    private fun BattleState.under(weather: Weather) = copy(weather = WeatherState(weather, 5))
    private fun BattleState.hurt(hp: Int) = withPlayer { it.copy(hp = hp) }

    @Test
    fun `the 40 items are in the catalog, and one that is not needed changes nothing`() {
        assertEquals(40, SUPPORT_ITEMS.size)
        SUPPORT_ITEMS.keys.forEach { assertTrue(HeldItemCatalog.isObject(it), it) }
        assertEquals(emptySet(), SUPPORT_ITEMS.keys intersect LATER)
        // Nothing for these to do in a turn of Splash, with the same draws as without them
        val quiet = SUPPORT_ITEMS.keys - setOf("flame-orb", "toxic-orb", "sticky-barb", "quick-claw", "lagging-tail") - HALVING
        val plain = holder(null, "splash").play("splash", random = Random(7)).events
        quiet.forEach { assertEquals(plain, holder(it, "splash").play("splash", random = Random(7)).events, it) }
    }

    @Test
    fun `Muscle Band powers up physical moves and Wise Glasses special ones, in silence`() {
        for ((item, own, other) in listOf(Triple("muscle-band", "earthquake", "surf"), Triple("wise-glasses", "surf", "earthquake"))) {
            fun with(held: String?, move: String) = holder(held, "earthquake", "surf").play(move)
            assertEquals(1.1, ratio(with(item, own), with(null, own)), 0.03, item)
            assertEquals(with(null, other).events, with(item, other).events, item)
            assertEquals(emptyList(), with(item, own).used)
            assertFalse(with(item, own).mine.itemSeen)
        }
    }

    @Test
    fun `Muscle Band also powers up Struggle, and Wise Glasses do not`() {
        fun struggle(item: String?) = holder(item, "tackle")
            .withPlayer { it.copy(moves = it.moves.map { move -> move.copy(pp = 0) }) }.play(BattleConfig.STRUGGLE)
        assertTrue(struggle("muscle-band").dealt().single() > struggle(null).dealt().single())
        assertEquals(struggle(null).dealt(), struggle("wise-glasses").dealt())
    }

    @Test
    fun `Metronome grows a fifth with each use in a row, up to twice the damage`() {
        var with = holder("metronome", "tackle", "scratch").withRival { it.copy(stats = it.stats.copy(hp = 9999), hp = 9999) }
        var without = with.withPlayer { it.copy(heldItem = null) }
        val growth = (0..6).map {
            val own = with.play("tackle")
            val plain = without.play("tackle")
            with = own.state
            without = plain.state
            ratio(own, plain)
        }
        listOf(1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.0).zip(growth).forEach { (expected, real) -> assertEquals(expected, real, 0.05) }

        val other = with.play("scratch")
        assertEquals(1.0, ratio(other, without.play("scratch")))
        assertEquals(1.0, ratio(other.state.play("tackle"), without.play("tackle")))
        // One that misses, or a turn lost, starts it again
        val missed = with.play("tackle", random = Always(99)).let {
            with.withRival { rival -> rival.copy(stages = mapOf(Stat.EVASION to 6)) }.play("tackle", random = Always(99))
        }
        assertEquals(1, missed.all<Missed>().size)
        assertEquals(0, missed.mine.insisting?.times)
        val asleep = with.withPlayer { it.copy(status = Status.SLEEP, statusTurns = 5) }.play("tackle")
        assertEquals(0, asleep.mine.insisting?.times)
    }

    @Test
    fun `the turn a move takes to get ready counts once for Metronome`() {
        fun dig(item: String?) = duel(plain(MACHAMP, "dig").holding(item), plain(SNORLAX, "splash")).play("dig")
        assertEquals(1.2, ratio(dig("metronome"), dig(null)), 0.03)
        assertEquals(2, dig("metronome").mine.insisting?.times)
    }

    @Test
    fun `Punching Glove powers up the fists, which touch nobody`() {
        fun with(item: String?, move: String, ability: String = NO_ABILITY, random: Random = Unlucky()) =
            holder(item, move, rival = able(ability, SNORLAX, "splash")).play(move, random = random)
        assertEquals(1.1, ratio(with("punching-glove", "fire-punch"), with(null, "fire-punch")), 0.03)
        assertEquals(1.0, ratio(with("punching-glove", "tackle"), with(null, "tackle")))

        assertEquals(Status.PARALYSIS, with(null, "mach-punch", "static", Always(0)).mine.status)
        assertNull(with("punching-glove", "mach-punch", "static", Always(0)).mine.status)
        assertEquals(Status.PARALYSIS, with("punching-glove", "tackle", "static", Always(0)).mine.status)
    }

    @Test
    fun `Loaded Dice makes a move of 2 to 5 hits land 4 or 5`() {
        fun hits(item: String?, move: String, roll: Int) = BattleTurn(holder(item, move), Always(roll)).let {
            it.loadDice(me, 2)
        }
        assertEquals(5, hits("loaded-dice", "fury-attack", 0))
        assertEquals(4, hits("loaded-dice", "fury-attack", 1))
        assertEquals(2, hits(null, "fury-attack", 0))
        assertEquals(2, holder("loaded-dice", "double-kick").play("double-kick").dealt().size)
        (1..40).forEach { seed ->
            val landed = holder("loaded-dice", "rock-blast", rival = plain(SNORLAX, "splash"))
                .withPlayer { it.copy(lockTurns = 2) }.play("rock-blast", random = Random(seed)).dealt().size
            assertTrue(landed in 4..5, "$landed")
        }
    }

    @Test
    fun `Scope Lens and Razor Claw make critical hits more likely`() {
        // 1 in 24 becomes 1 in 8
        for (item in listOf("scope-lens", "razor-claw")) {
            assertEquals(1, holder(item, "tackle").play("tackle", random = Draws(8, 0)).all<Critical>().size, item)
            assertEquals(0, holder(null, "tackle").play("tackle", random = Draws(8, 0)).all<Critical>().size)
            assertEquals(1, holder(item, "slash").play("slash", random = Draws(2, 0)).all<Critical>().size, item)
            assertEquals(emptyList(), holder(item, "tackle").play("tackle").used)
        }
    }

    @Test
    fun `Wide Lens, Zoom Lens and Bright Powder change the accuracy`() {
        assertEquals(70, chanceOf("blizzard", holder(null, "blizzard")))
        assertEquals(76, chanceOf("blizzard", holder("wide-lens", "blizzard")))
        assertEquals(70, chanceOf("blizzard", holder("zoom-lens", "blizzard")))
        assertEquals(83, chanceOf("blizzard", holder("zoom-lens", "blizzard"), late = true))
        assertEquals(62, chanceOf("blizzard", holder(null, "blizzard", rival = plain(SNORLAX, "splash").holding("bright-powder"))))
        listOf("wide-lens", "zoom-lens").forEach { item ->
            assertEquals(30, chanceOf("fissure", holder(item, "fissure"), late = true))
            assertNull(chanceOf("swift", holder(item, "swift"), late = true))
        }
    }

    @Test
    fun `Zoom Lens only counts once the target has acted or changed`() {
        // It hits below 83, and below 70 when it goes first
        fun hits(rival: Int) = duel(plain(MACHAMP, "blizzard").holding("zoom-lens"), plain(rival, "splash"))
            .play("blizzard", random = Draws(100, 75)).dealt().isNotEmpty()
        assertTrue(hits(charizard))
        assertFalse(hits(GEODUDE))
    }

    @Test
    fun `King's Rock and Razor Fang may make flinch with the moves that do not already`() {
        for (item in listOf("kings-rock", "razor-fang")) {
            fun flinches(
                move: String,
                random: Random = Always(9),
                held: String? = item,
                rival: NewPokemon = plain(SNORLAX, "splash"),
                own: String = NO_ABILITY,
            ) = MessageKey.FLINCHED in duel(able(own, charizard, move).holding(held), rival).play(move, random = random).told(foe)

            assertTrue(flinches("tackle"), item)
            assertFalse(flinches("tackle", Always(10)))
            assertFalse(flinches("tackle", held = null))
            assertTrue(flinches("seismic-toss"))
            assertTrue(flinches("tackle", Always(19), own = "serene-grace"))
            assertFalse(flinches("tackle", rival = able("shield-dust", SNORLAX, "splash")))
            assertFalse(flinches("tackle", rival = able("inner-focus", SNORLAX, "splash")))
            assertFalse(flinches("tackle", rival = plain(SNORLAX, "splash").holding("covert-cloak")))
            // Headbutt has its own chance, of 30
            assertTrue(flinches("headbutt", Always(29)))
            assertFalse(flinches("headbutt", Always(30)))
            assertFalse(flinches("splash"))
        }
    }

    @Test
    fun `each hit of a move has its chance with King's Rock`() {
        val turn = { roll: Random -> BattleTurn(holder("kings-rock", "double-kick"), roll) }
        val second = object : Random() {
            private var drawn = 0
            override fun nextBits(bitCount: Int) = 0
            override fun nextInt(until: Int) = if (++drawn == 2) 0 else until - 1
        }
        assertTrue(turn(second).startled(me, Pokedex.move("double-kick"), hits = 2, grace = 1))
        assertFalse(turn(Draws(100, 99)).startled(me, Pokedex.move("double-kick"), hits = 2, grace = 1))
    }

    @Test
    fun `Power Herb saves the turn of getting ready, once`() {
        // It is of no use to Sky Drop
        for ((move, told) in BattleConfig.CHARGING - SKY_DROP) {
            // Neither immune to any of them nor too heavy to be taken up
            val first = holder("power-herb", move, rival = plain(SQUIRTLE, "splash"))
                .withPlayer { it.copy(lockTurns = 5) }.withRival { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }.play(move)
            assertEquals(1, first.all<MoveUsed>().count { it.side == me }, move)
            assertEquals(1, first.state.turn - 1, move)
            val at = first.events.indexOf(Item(me, MACHAMP, "power-herb", true))
            val warmsUp = first.events[at - 1] is BattleEvent.StatChanged
            assertEquals(Message(told, me), first.events[if (warmsUp) at - 2 else at - 1], move)
            assertEquals(MoveUsed(me, move), first.events[at + 1])
            assertEquals(if (move == "geomancy") 0 else 1, first.dealt().size, move)
            assertEquals("power-herb", first.mine.spentItem)
            assertNull(first.mine.lock)
            // The next one takes its two turns
            assertEquals(2, first.state.play(move).state.turn - first.state.turn, move)
        }
        val sunny = holder("power-herb", "solar-beam").under(Weather.SUN).play("solar-beam")
        assertEquals("power-herb", sunny.mine.heldItem)
    }

    @Test
    fun `Quick Claw sometimes goes first among the moves of its priority, and stays`() {
        fun first(own: String, other: String, roll: Int) =
            duel(plain(GEODUDE, "tackle", "quick-attack").holding("quick-claw"), plain(charizard, "tackle", "quick-attack", "splash"))
                .play(own, other, Draws(100, roll))
        val fast = first("tackle", "tackle", 19)
        assertEquals(Item(me, GEODUDE, "quick-claw", false), fast.events.first())
        assertEquals(me, fast.all<MoveUsed>().first().side)
        assertEquals("quick-claw", fast.mine.heldItem)
        assertFalse(MessageKey.RUSHES in fast.told(me))

        val slow = first("tackle", "tackle", 20)
        assertEquals(foe, slow.all<MoveUsed>().first().side)
        assertEquals(emptyList(), slow.used)
        assertEquals(foe, first("tackle", "quick-attack", 0).all<MoveUsed>().first().side)
    }

    @Test
    fun `Focus Band holds on one time in ten with 1 HP, as many times as it is lucky`() {
        fun blow(roll: Int, move: String = "surf", item: String? = "focus-band") =
            duel(plain(GEODUDE, "splash").holding(item), plain(charizard, move)).hurt(3)
                .withRival { it.copy(lockTurns = 5) }.play("splash", move, Always(roll))
        val held = blow(9)
        assertEquals(1, held.mine.hp)
        val at = held.events.indexOf(Item(me, GEODUDE, "focus-band", false))
        assertTrue(held.events[at + 1] is Damage)
        assertEquals("focus-band", held.mine.heldItem)
        assertTrue(blow(10).mine.fainted)
        assertTrue(blow(9, item = null).mine.fainted)
        assertEquals(1, blow(9, "seismic-toss").mine.hp)
        assertEquals(1, blow(0, "sheer-cold").mine.hp)
        // What is not a hit goes through
        val burnt = duel(plain(GEODUDE, "splash").holding("focus-band")).withPlayer { it.copy(hp = 1, status = Status.BURN) }
        assertTrue(burnt.play("splash", random = Always(0)).mine.fainted)
    }

    @Test
    fun `Focus Band does not go off when Sturdy or Endure already hold on, nor for a hit that leaves HP`() {
        val sturdy = duel(able("sturdy", GEODUDE, "splash").holding("focus-band"), plain(SQUIRTLE, "surf"))
            .withPlayer { it.copy(stats = it.stats.copy(hp = 5), hp = 5) }.play("splash", "surf", Always(1))
        assertEquals(1, sturdy.mine.hp)
        assertEquals(emptyList(), sturdy.used)
        val light = duel(plain(SNORLAX, "splash").holding("focus-band"), plain(GEODUDE, "tackle")).play("splash", "tackle", Always(0))
        assertEquals(emptyList(), light.used)
    }

    @Test
    fun `Air Balloon keeps Ground moves off and pops with any other hit`() {
        val state = duel(plain(SNORLAX, "splash").holding("air-balloon"), plain(GEODUDE, "earthquake", "tackle", "splash"))
        val safe = state.play("splash", "earthquake")
        assertEquals(emptyList(), safe.dealt(me))
        assertEquals(listOf(Item(me, SNORLAX, "air-balloon", false)), safe.all<Item>())
        assertFalse(MessageKey.NO_EFFECT in safe.told(me))
        assertEquals("air-balloon", safe.mine.heldItem)

        val popped = safe.state.play("splash", "tackle")
        assertEquals(Item(me, SNORLAX, "air-balloon", true), popped.all<Item>().single())
        assertTrue(popped.events.indexOfFirst { it is Damage } < popped.events.indexOfFirst { it is Item })
        assertEquals("air-balloon", popped.mine.spentItem)
        assertEquals(1, popped.state.play("splash", "earthquake").dealt(me).size)
        assertEquals("air-balloon", popped.mine.pokemon.heldItem)
    }

    @Test
    fun `Air Balloon does not pop with what is not a hit, and says nothing when a type already does it`() {
        val poisoned = duel(plain(SNORLAX, "splash").holding("air-balloon")).withPlayer { it.copy(status = Status.POISON) }.play("splash")
        assertEquals("air-balloon", poisoned.mine.heldItem)
        val flying = duel(plain(charizard, "splash").holding("air-balloon"), plain(GEODUDE, "earthquake")).play("splash", "earthquake")
        assertEquals(emptyList(), flying.used)
        assertTrue(MessageKey.NO_EFFECT in flying.told(me))
        val balloon = duel(plain(SNORLAX, "splash").holding("air-balloon")).player.current
        assertFalse(balloon.grounded)
        assertTrue(balloon.copy(volatiles = setOf(Volatile.HEAVY)).grounded)
        val heavy = balloon.copy(volatiles = setOf(Volatile.HEAVY))
        assertEquals(1.0, multiplierOf(Pokedex.move("earthquake"), balloon, heavy))
    }

    @Test
    fun `Safety Goggles keep off powders and sand`() {
        fun powder(item: String?) = duel(plain(SNORLAX, "splash").holding(item), plain(BULBASAUR, "sleep-powder", "sing"))
            .withRival { it.copy(lockTurns = 5) }
        val safe = powder("safety-goggles").play("splash", "sleep-powder")
        assertNull(safe.mine.status)
        assertEquals(listOf(Item(me, SNORLAX, "safety-goggles", false)), safe.all<Item>())
        assertEquals(Status.SLEEP, powder(null).play("splash", "sleep-powder").mine.status)
        assertEquals(Status.SLEEP, powder("safety-goggles").play("splash", "sing").mine.status)

        fun sand(item: String?) = holder(item, "splash").under(Weather.SANDSTORM).play("splash")
        assertEquals(1, sand(null).lostTo(DamageSource.SANDSTORM).count { it.side == me })
        assertEquals(0, sand("safety-goggles").lostTo(DamageSource.SANDSTORM).count { it.side == me })
        assertEquals(emptyList(), sand("safety-goggles").used)

        fun spores(item: String?) = holder(item, "tackle", rival = able("effect-spore", SNORLAX, "splash"))
            .play("tackle", random = Always(0)).mine.status
        assertEquals(Status.SLEEP, spores(null))
        assertNull(spores("safety-goggles"))
    }

    @Test
    fun `Covert Cloak keeps off the additional effects of a hit and nothing else`() {
        fun after(item: String?, move: String, ability: String = NO_ABILITY) =
            duel(plain(SNORLAX, "splash").holding(item), able(ability, MAGNEMITE, move)).play("splash", move, Always(0)).mine
        assertEquals(Status.BURN, after(null, "flamethrower").status)
        assertNull(after("covert-cloak", "flamethrower").status)
        assertNotEquals(emptyMap(), after(null, "psychic").stages)
        assertEquals(emptyMap(), after("covert-cloak", "psychic").stages)
        assertNull(after("covert-cloak", "tri-attack").status)
        assertNull(after("covert-cloak", "tackle", "poison-touch").status)
        // Mold Breaker only goes through abilities
        assertNull(after("covert-cloak", "flamethrower", "mold-breaker").status)
        assertEquals(Status.BURN, after("covert-cloak", "will-o-wisp").status)
        assertTrue(after("covert-cloak", "wrap").trapTurns > 0)
    }

    @Test
    fun `Clear Amulet stops the others from lowering its stats, and not itself`() {
        fun lowered(item: String?, move: String, ability: String = NO_ABILITY) =
            duel(plain(SNORLAX, "splash", "superpower").holding(item), able(ability, charizard, move))
        val growl = lowered("clear-amulet", "growl").play("splash", "growl")
        assertEquals(emptyMap(), growl.mine.stages)
        assertEquals(listOf(Item(me, SNORLAX, "clear-amulet", false)), growl.all<Item>())
        assertEquals(-1, lowered(null, "growl").play("splash", "growl").mine.stage(Stat.ATTACK))
        // That of a hit is stopped without a word
        val hit = lowered("clear-amulet", "psychic").play("splash", "psychic", Always(0))
        assertEquals(emptyMap(), hit.mine.stages)
        assertEquals(emptyList(), hit.used)
        assertEquals(emptyMap(), lowered("clear-amulet", "splash", "intimidate").player.current.stages)
        val turn = BattleTurn(lowered("clear-amulet", "splash"), Unlucky())
        turn.boost(me, listOf(Stat.ATTACK to -1, Stat.SPEED to -1), me)
        assertEquals(-1, turn.active(me).stage(Stat.SPEED))
        turn.boost(me, listOf(Stat.DEFENSE to 1), foe)
        assertEquals(1, turn.active(me).stage(Stat.DEFENSE))
    }

    @Test
    fun `Ability Shield keeps the ability from being changed, taken away or ignored`() {
        fun shielded(ability: String, move: String, item: String? = "ability-shield", other: String = NO_ABILITY) =
            duel(able(ability, SNORLAX, "splash", "role-play").holding(item), able(other, charizard, move))
        for (move in listOf("gastro-acid", "worry-seed")) {
            val kept = shielded("thick-fat", move).play("splash", move)
            assertEquals("thick-fat", kept.mine.ability, move)
            assertEquals(listOf("ability-shield"), kept.used)
            assertFalse(kept.failed(foe))
            assertNotEquals("thick-fat", shielded("thick-fat", move, null).play("splash", move).mine.ability)
        }
        assertEquals("levitate", shielded("levitate", "splash", other = "neutralizing-gas").player.current.ability)
        assertEquals(NO_ABILITY, shielded("levitate", "splash", null, "neutralizing-gas").player.current.ability)
        assertEquals(emptyList(), shielded("levitate", "earthquake", other = "mold-breaker").play("splash", "earthquake").dealt(me))
        assertEquals(1, shielded("levitate", "earthquake", null, "mold-breaker").play("splash", "earthquake").dealt(me).size)
        // Not even by itself
        val role = shielded("thick-fat", "splash", other = "blaze").play("role-play")
        assertEquals("thick-fat", role.mine.ability)
        assertFalse(role.failed())
        assertEquals("trace", shielded("trace", "splash", other = "blaze").player.current.ability)
        assertEquals("blaze", shielded("trace", "splash", null, "blaze").player.current.ability)
    }

    @Test
    fun `Ability Shield also holds against a gas that was already there`() {
        val team = listOf(plain(SQUIRTLE, "splash"), able("thick-fat", SNORLAX, "splash").holding("ability-shield"))
        val state = teams(team, listOf(able("neutralizing-gas", charizard, "splash")))
        val out = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals("thick-fat", out.mine.ability)
        assertEquals(listOf("ability-shield"), out.used)
    }

    @Test
    fun `Protective Pads keep off what touching does, but not what its holder does by touching`() {
        fun after(item: String?, ability: String, own: String = NO_ABILITY) =
            duel(able(own, MACHAMP, "tackle").holding(item), able(ability, SNORLAX, "splash")).play("tackle", random = Always(0))
        for ((ability, status) in mapOf("static" to Status.PARALYSIS, "flame-body" to Status.BURN, "effect-spore" to Status.SLEEP)) {
            assertEquals(status, after(null, ability).mine.status)
            assertNull(after("protective-pads", ability).mine.status, ability)
        }
        assertEquals(Status.POISON, after("protective-pads", NO_ABILITY, "poison-touch").theirs.status)
        assertEquals(emptyList(), after("protective-pads", "static").used)
    }

    @Test
    fun `Utility Umbrella takes away what sun and rain do to its holder`() {
        fun hit(item: String?, move: String, weather: Weather?): Int {
            val state = duel(plain(SNORLAX, "splash").holding(item), plain(charizard, move))
            return (if (weather == null) state else state.under(weather)).play("splash", move).dealt(me).single()
        }
        val fire = hit(null, "flamethrower", null)
        assertTrue(hit(null, "flamethrower", Weather.SUN) > fire)
        assertEquals(fire, hit("utility-umbrella", "flamethrower", Weather.SUN))
        assertEquals(fire, hit("utility-umbrella", "flamethrower", Weather.RAIN))

        fun speed(item: String?, weather: Weather) = able("chlorophyll", SNORLAX, "splash").holding(item).let(::duel)
            .player.current.speed(Conditions(weather))
        assertEquals(2 * speed("utility-umbrella", Weather.SUN), speed(null, Weather.SUN))
        // Against it Thunder may miss in the rain, and it charges Solar Beam in the sun
        val sheltered = holder(null, "thunder", rival = plain(SNORLAX, "splash").holding("utility-umbrella")).under(Weather.RAIN)
        assertEquals(70, chanceOf("thunder", sheltered))
        assertNull(chanceOf("thunder", sheltered.withRival { it.copy(heldItem = null) }))
        fun turns(item: String?) = holder(item, "solar-beam").under(Weather.SUN).let { it.play("solar-beam").state.turn - it.turn }
        assertEquals(1, turns(null))
        assertEquals(2, turns("utility-umbrella"))
        fun healed(item: String?) = holder(item, "synthesis").under(Weather.SUN).hurt(1).play("synthesis").all<Heal>().single().amount
        assertTrue(healed("utility-umbrella") < healed(null))
        fun residual(ability: String, item: String?) =
            duel(able(ability, SNORLAX, "splash").holding(item)).under(Weather.SUN).play("splash").lostTo(DamageSource.ABILITY).size
        assertEquals(1 to 0, residual("dry-skin", null) to residual("dry-skin", "utility-umbrella"))
        assertEquals(1 to 0, residual("solar-power", null) to residual("solar-power", "utility-umbrella"))
        fun raised(item: String?) = holder(item, "growth").under(Weather.SUN).play("growth").mine.stage(Stat.ATTACK)
        assertEquals(2 to 1, raised(null) to raised("utility-umbrella"))
        assertTrue(Conditions(Weather.SUN).prevents(Status.FREEZE, holder(null, "splash").player.current))
        assertFalse(Conditions(Weather.SUN).prevents(Status.FREEZE, holder("utility-umbrella", "splash").player.current))
        // The sand still gets in
        assertEquals(Weather.SANDSTORM, Conditions(Weather.SANDSTORM).over(holder("utility-umbrella", "splash").player.current))
    }

    @Test
    fun `Shell Bell gives back an eighth of the damage of the whole move`() {
        val hit = holder("shell-bell", "double-kick").hurt(20).play("double-kick")
        val heal = hit.all<Heal>().single()
        assertEquals(hit.dealt().sum() / 8, heal.amount)
        assertEquals(hit.events.indexOf(heal) - 1, hit.events.indexOf(Item(me, MACHAMP, "shell-bell", false)))
        assertEquals("shell-bell", hit.mine.heldItem)

        assertEquals(emptyList(), holder("shell-bell", "tackle").play("tackle").used)
        assertEquals(emptyList(), holder("shell-bell", "growl").hurt(20).play("growl").used)
        // Sheer Force gives it up with the effect of the move
        val sheer = duel(able("sheer-force", MACHAMP, "headbutt", "tackle").holding("shell-bell"), plain(SNORLAX, "splash")).hurt(20)
        assertEquals(emptyList(), sheer.play("headbutt").used)
        assertEquals(listOf("shell-bell"), sheer.play("tackle").used)
        val struggle = holder("shell-bell", "tackle").hurt(100)
            .withPlayer { it.copy(moves = it.moves.map { move -> move.copy(pp = 0) }) }.play(BattleConfig.STRUGGLE)
        assertEquals(listOf("shell-bell"), struggle.used)
    }

    @Test
    fun `Big Root adds three tenths to what it drains, also from seeds and roots`() {
        fun drained(item: String?, ability: String = NO_ABILITY) = holder(item, "giga-drain", rival = able(ability, SNORLAX, "splash"))
            .hurt(10).play("giga-drain")
        val plain = drained(null).all<Heal>().single().amount
        val rooted = drained("big-root")
        assertEquals(plain * 5324 / 4096, rooted.all<Heal>().single().amount)
        assertEquals(emptyList(), rooted.used)
        val ooze = { item: String? -> drained(item, "liquid-ooze").withLoss() }
        assertTrue(ooze("big-root") >= ooze(null))
        fun residual(item: String?, change: (Combatant) -> Combatant) =
            holder(item, "splash").hurt(10).withPlayer(change).play("splash").all<Heal>().single().amount
        val roots: List<(Combatant) -> Combatant> = listOf({ it.copy(aquaRing = true) }, { it.copy(rooted = true) })
        for (change in roots) {
            assertEquals(residual(null, change) * 5324 / 4096, residual("big-root", change))
        }
        fun seeded(item: String?) = holder(item, "splash").hurt(10).withRival { it.copy(seeded = true) }.play("splash").all<Heal>().single().amount
        assertEquals(seeded(null) * 5324 / 4096, seeded("big-root"))
        // Not what it heals by itself
        fun recovered(item: String?) = holder(item, "recover").hurt(10).play("recover").all<Heal>().single().amount
        assertEquals(recovered(null), recovered("big-root"))
    }

    private fun TurnResult.withLoss() = lostTo(DamageSource.ABILITY).single().amount

    @Test
    fun `Berry Juice gives 20 HP with half of them or less, once`() {
        val max = holder(null, "splash").player.current.stats.hp
        val drunk = holder("berry-juice", "splash").hurt(max / 2).play("splash")
        assertEquals(max / 2 + 20, drunk.mine.hp)
        assertEquals(listOf(Item(me, MACHAMP, "berry-juice", true)), drunk.all<Item>())
        assertEquals("berry-juice" to null, drunk.mine.spentItem to drunk.mine.heldItem)
        assertEquals("berry-juice", drunk.mine.pokemon.heldItem)
        assertEquals(emptyList(), holder("berry-juice", "splash").hurt(max / 2 + 1).play("splash").used)
        assertEquals(emptyList(), drunk.state.hurt(5).play("splash").used)
    }

    @Test
    fun `White Herb takes back every lowered stat and leaves the raised ones, once`() {
        val state = holder("white-herb", "splash", "superpower", rival = plain(charizard, "growl", "splash"))
            .withPlayer { it.copy(stages = mapOf(Stat.SPEED to 2)) }
        val back = state.play("splash", "growl")
        assertEquals(mapOf(Stat.SPEED to 2), back.mine.stages)
        val at = back.events.indexOf(Item(me, MACHAMP, "white-herb", true))
        assertTrue(back.events[at - 1] is StatChanged)
        assertEquals(StagesSet(me, mapOf(Stat.SPEED to 2)), back.events[at + 1])
        assertEquals(-1, back.state.play("splash", "growl").mine.stage(Stat.ATTACK))
        // Also what it lowers by itself
        val own = state.play("superpower")
        assertEquals(listOf("white-herb"), own.used)
        assertEquals(0, own.mine.stage(Stat.ATTACK))
    }

    @Test
    fun `White Herb answers to an Intimidate as the battle starts`() {
        val start = BattleEngine.start(
            listOf(plain(MACHAMP, "splash").holding("white-herb")),
            listOf(able("intimidate", SNORLAX, "splash")),
            TRAINER,
            Unlucky(),
        )
        assertEquals(emptyMap(), start.mine.stages)
        assertEquals("white-herb", start.mine.spentItem)
    }

    @Test
    fun `Mental Herb frees from love and from what limits the moves, once`() {
        val changes = mapOf<String, (Combatant) -> Combatant>(
            "love" to { it.copy(infatuated = true) },
            "taunt" to { it.copy(tauntTurns = 3) },
            "encore" to { it.copy(encored = Encored("splash", 3)) },
            "disable" to { it.copy(disabled = Disabled("tackle", 3)) },
        )
        for ((name, change) in changes) {
            val turn = BattleTurn(holder("mental-herb", "splash", "tackle").withPlayer(change), Unlucky())
            turn.eatBerries()
            assertEquals<List<BattleEvent>>(listOf(Item(me, MACHAMP, "mental-herb", true)), turn.events, name)
            turn.active(me).run { assertTrue(!infatuated && tauntTurns == 0 && encored == null && disabled == null, name) }
        }
        val taunted = holder("mental-herb", "splash", rival = plain(charizard, "taunt")).play("splash", "taunt")
        assertEquals(MoveUsed(me, "splash"), taunted.all<MoveUsed>().last())
        assertEquals(3, taunted.state.withPlayer { it.copy(moves = it.moves) }.play("splash", "taunt").mine.tauntTurns + 1)
    }

    @Test
    fun `the orbs give their status as the turn ends, which hurts from the next one`() {
        for ((item, status) in mapOf("flame-orb" to Status.BURN, "toxic-orb" to Status.BAD_POISON)) {
            val first = holder(item, "splash").play("splash")
            assertEquals<List<BattleEvent>>(listOf(Item(me, MACHAMP, item, false), StatusApplied(me, status)), first.events.takeLast(2))
            assertEquals(emptyList(), first.all<Damage>())
            val second = first.state.play("splash")
            assertEquals(emptyList(), second.used)
            assertEquals(first.mine.stats.hp / 16, second.all<Damage>().single().amount)
            assertEquals(item, second.mine.heldItem)
            // It does not go back to the other side
            assertNull(duel(able("synchronize", MACHAMP, "splash").holding(item), plain(SNORLAX, "splash")).play("splash").theirs.status)
        }
        assertEquals(emptyList(), holder("flame-orb", "splash", id = charizard).play("splash").used)
        assertEquals(emptyList(), holder("toxic-orb", "splash", id = GASTLY).play("splash").used)
        assertEquals(emptyList(), duel(able("water-veil", MACHAMP, "splash").holding("flame-orb")).play("splash").used)
        val misty = holder("flame-orb", "splash").copy(terrain = TerrainState(Terrain.MISTY, 5)).play("splash")
        assertEquals(emptyList(), misty.used)
    }

    @Test
    fun `eight items halve the Speed, and Iron Ball also grounds`() {
        val speed = holder(null, "splash").player.current.speed()
        HALVING.forEach { item ->
            assertEquals(speed / 2, holder(item, "splash").player.current.speed(), item)
            assertEquals(item == "iron-ball", holder(item, "splash", id = charizard).player.current.grounded, item)
        }
        val slowed = duel(plain(charizard, "tackle").holding("macho-brace"), plain(MACHAMP, "tackle")).play("tackle", "tackle")
        assertEquals(foe, slowed.all<MoveUsed>().first().side)
        assertEquals(emptyList(), slowed.used)
        assertEquals(speed / 4, holder("macho-brace", "splash").withPlayer { it.copy(status = Status.PARALYSIS) }.player.current.speed())
    }

    @Test
    fun `Ground moves hit a Flying type with an Iron Ball for neutral damage`() {
        val state = duel(plain(charizard, "splash").holding("iron-ball"), plain(GEODUDE, "earthquake"))
        val quake = Pokedex.move("earthquake")
        assertEquals(1.0, multiplierOf(quake, state.rival.current, state.player.current))
        assertEquals(1, state.play("splash", "earthquake").dealt(me).size)
        // Gravity brings it down by itself, and then Fire counts
        val heavy = state.player.current.copy(volatiles = setOf(Volatile.HEAVY))
        assertEquals(2.0, multiplierOf(quake, state.rival.current, heavy))
        val levitating = duel(able("levitate", GASTLY, "splash").holding("iron-ball"), plain(GEODUDE, "earthquake"))
        assertEquals(1, levitating.play("splash", "earthquake").dealt(me).size)
    }

    @Test
    fun `Lagging Tail goes last in its priority, and is only told when that changes something`() {
        val moves = arrayOf("tackle", "quick-attack")
        val state = duel(plain(charizard, *moves).holding("lagging-tail"), plain(GEODUDE, *moves))
        val last = state.play("tackle", "tackle")
        assertEquals(foe, last.all<MoveUsed>().first().side)
        assertEquals(Item(me, charizard, "lagging-tail", false), last.events.first())
        val sooner = state.play("quick-attack", "tackle")
        assertEquals(me, sooner.all<MoveUsed>().first().side)
        assertEquals(emptyList(), sooner.used)
        assertEquals(emptyList(), state.play("tackle", "quick-attack").used)
        assertEquals(emptyList(), duel(plain(GEODUDE, "tackle").holding("lagging-tail"), plain(charizard, "tackle")).play("tackle", "tackle").used)
        val both = state.withRival { it.copy(heldItem = "lagging-tail") }.play("tackle", "tackle")
        assertEquals(me, both.all<MoveUsed>().first().side)
    }

    @Test
    fun `Sticky Barb hurts its holder each turn`() {
        val turn = holder("sticky-barb", "splash").play("splash")
        assertEquals(Item(me, MACHAMP, "sticky-barb", false), turn.all<Item>().single())
        assertEquals(turn.mine.stats.hp / 8, turn.lostTo(DamageSource.OWN_ITEM).single().amount)
        assertEquals(emptyList(), duel(able("magic-guard", MACHAMP, "splash").holding("sticky-barb")).play("splash").used)
        val fallen = holder("sticky-barb", "splash").hurt(1).play("splash")
        assertEquals(Outcome.LOST, fallen.state.outcome)
    }

    @Test
    fun `Sticky Barb sticks to who touches its holder with empty hands, and is still of its owner`() {
        fun touched(move: String, item: String? = null) =
            duel(plain(SNORLAX, "splash").holding("sticky-barb"), plain(charizard, move, "splash").holding(item)).play("splash", move)
        val stuck = touched("tackle")
        assertNull(stuck.mine.heldItem)
        assertNull(stuck.mine.spentItem)
        assertEquals("sticky-barb", stuck.mine.pokemon.heldItem)
        assertEquals("sticky-barb", stuck.theirs.heldItem)
        assertTrue(stuck.theirs.itemSeen)
        val at = stuck.events.indexOf(Message(MessageKey.BARB_STUCK, foe))
        assertEquals(Item(foe, charizard, "sticky-barb", false), stuck.events[at - 1])
        assertEquals(foe, stuck.lostTo(DamageSource.OWN_ITEM).single().side)

        assertEquals("sticky-barb", touched("swift").mine.heldItem)
        listOf("charcoal", "protective-pads").forEach { assertEquals("sticky-barb", touched("tackle", it).mine.heldItem, it) }
        // It comes back the same way
        val back = stuck.state.withPlayer { it.copy(moves = listOf(BattleMove("tackle", 35, 35))) }.play("tackle")
        assertEquals("sticky-barb" to null, back.mine.heldItem to back.theirs.heldItem)
    }

    @Test
    fun `Ring Target loses the immunities of its types and no other`() {
        fun hit(item: String?, id: Int, move: String, ability: String = NO_ABILITY) =
            duel(able(ability, id, "splash").holding(item), plain(MACHAMP, move)).play("splash", move, Always(0))
        assertEquals(emptyList(), hit(null, GASTLY, "tackle").dealt(me))
        assertEquals(1, hit("ring-target", GASTLY, "tackle").dealt(me).size)
        assertEquals(1, hit("ring-target", charizard, "earthquake").dealt(me).size)
        assertEquals(Status.PARALYSIS, hit("ring-target", GEODUDE, "thunder-wave").mine.status)
        assertNull(hit(null, GEODUDE, "thunder-wave").mine.status)
        assertEquals(emptyList(), hit("ring-target", SNORLAX, "earthquake", "levitate").dealt(me))
        assertEquals(emptyList(), hit("ring-target", GASTLY, "tackle").used)
        // The other type still counts: Gastly is also a Poison one, which resists Fighting
        val ghost = duel(plain(GASTLY, "splash").holding("ring-target")).player.current
        assertEquals(0.5, multiplierOf(Pokedex.move("mach-punch"), ghost, ghost))
        // And it still cannot be poisoned
        assertNull(hit("ring-target", GASTLY, "toxic").mine.status)
    }

    @Test
    fun `the rival does not play against an item it has not seen`() {
        val state = duel(plain(SNORLAX, "splash").holding("air-balloon"), plain(GEODUDE, "earthquake", "tackle"))
            .copy(rules = TRAINER.copy(difficulty = Difficulty.HARD))
        assertEquals(Action.UseMove("earthquake"), BattleAi.action(state, Unlucky()))
        assertEquals(Action.UseMove("tackle"), BattleAi.action(state.play("splash", "earthquake").state, Unlucky()))
    }

    @Test
    fun `a battle saved halfway keeps what is spent, stuck and counted`() {
        fun reload(state: BattleState) = Json.decodeFromString<BattleState>(Json.encodeToString(state)).also { assertEquals(state, it) }
        val popped = duel(plain(SNORLAX, "splash").holding("air-balloon"), plain(GEODUDE, "tackle")).play("splash", "tackle").state
        assertNull(reload(popped).player.current.heldItem)
        val counted = holder("metronome", "tackle").play("tackle").state
        assertEquals(Insisting("tackle", 1), reload(counted).player.current.insisting)
        val plain = holder(null, "tackle").play("tackle").state
        assertFalse("insisting" in Json.encodeToString(plain))
    }

    @Test
    fun `Mental Herb also cures the block a Psychic Noise leaves`() {
        val turn = duel(plain(charizard, "psychic-noise"), plain(SNORLAX, "splash").copy(heldItem = "mental-herb")).play("psychic-noise")
        assertEquals(0, turn.theirs.healBlock)
        assertEquals("mental-herb", turn.theirs.spentItem)
        val without = duel(plain(charizard, "psychic-noise"), plain(SNORLAX, "splash")).play("psychic-noise")
        assertEquals(1, without.theirs.healBlock)
    }
}
