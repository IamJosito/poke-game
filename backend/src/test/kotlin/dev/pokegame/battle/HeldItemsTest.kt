package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private val TYPES = (
    "normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy"
    ).split(" ")
private val FAMILIES = listOf("type-booster", "plate", "incense", "gem", "type-berry")

/** Never moves the turn order nor hits, but changes the accuracy or the order */
private val ODD_INCENSES = setOf("lax-incense", "full-incense")

class HeldItemsTest : DuelTest() {
    private val items = HeldItemCatalog.ITEMS.filter { it.family in FAMILIES }

    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private fun plainMove(type: String): Move = Pokedex.move("tackle").copy(type = type)
    private fun TurnResult.dealt(side: SideId = foe) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.map { it.amount }

    /** The only type of the moves [item] powers up or softens, and by how much; fails if there are more */
    private fun reach(change: (Move) -> Double): Map<String, Double> =
        TYPES.associateWith { change(plainMove(it)) }.filterValues { it != 1.0 }

    private fun turnWith(item: String) = BattleTurn(duel(plain(charizard, "tackle").holding(item)), Unlucky())

    @Test
    fun `there are 78 items of a type, and each one does something`() {
        assertEquals(78, items.size)
        val others = listOf(BERRIES, SUPPORT_ITEMS, TACTICAL_ITEMS, RARE_ITEMS, SPECIES_ITEMS, REWARD_ITEMS).flatMap { it.keys }
        assertEquals(items.map { it.id }.toSet(), HELD_ITEMS.keys - others.toSet())
    }

    @Test
    fun `each booster, plate and incense powers up the moves of its type and no other, and is not spent`() {
        val boosters = items.filter { it.family in FAMILIES.take(3) && it.id !in ODD_INCENSES }
        assertEquals(40, boosters.size)
        val byType = boosters.groupBy { item ->
            val turn = turnWith(item.id)
            val (type, boost) = reach { turn.itemPower(me, it) }.entries.single()
            assertEquals(1.2, boost, item.id)
            assertEquals(item.id, turn.active(me).heldItem)
            // The description of the catalog names it as well
            assertTrue(type in item.description.en.lowercase(), "${item.id}: $type")
            type
        }
        assertEquals(TYPES.toSet(), byType.keys)
        ODD_INCENSES.forEach { item -> assertEquals(emptyMap(), reach { turnWith(item).itemPower(me, it) }, item) }
    }

    @Test
    fun `each gem powers up a move of its type and no other, and only that one spends it`() {
        val gems = items.filter { it.family == "gem" }
        assertEquals(TYPES.map { "$it-gem" }.toSet(), gems.map { it.id }.toSet())
        for (gem in gems) {
            for (type in TYPES) {
                val turn = turnWith(gem.id)
                val own = gem.id == "$type-gem"
                assertEquals(if (own) 1.3 else 1.0, turn.spendOn(me, plainMove(type)), "${gem.id} with $type")
                assertEquals(gem.id.takeUnless { own }, turn.active(me).heldItem)
                assertEquals(if (own) listOf(Item(me, charizard, gem.id, true)) else emptyList(), turn.events)
            }
        }
    }

    @Test
    fun `each berry halves a super effective hit of its type and no other, and is eaten`() {
        val berries = items.filter { it.family == "type-berry" }
        assertEquals(18, berries.size)
        val softened = berries.associate { berry ->
            fun left(type: String, multiplier: Double): Double {
                val turn = turnWith(berry.id)
                val left = turn.softenedByItem(me, Strike(turn.active(foe), turn.active(me), type, true, multiplier))
                assertEquals(left == 1.0, turn.active(me).heldItem == berry.id)
                assertEquals(if (left == 1.0) 0 else 1, turn.events.size)
                return left
            }
            val (type, by) = TYPES.associateWith { left(it, 2.0) }.filterValues { it != 1.0 }.entries.single()
            assertEquals(0.5, by, berry.id)
            assertTrue(type in berry.description.en.lowercase(), "${berry.id}: $type")
            listOf(0.5, 1.0).forEach { assertEquals(if (type == "normal") 0.5 else 1.0, left(type, it), berry.id) }
            assertEquals(0.5, left(type, 4.0))
            type to berry.id
        }
        assertEquals(TYPES.toSet(), softened.keys)
        assertEquals("chilan-berry", softened["normal"])
    }

    @Test
    fun `Charcoal gives a Fire move a fifth more, every time and without a word`() {
        fun fight(item: String?) = duel(plain(charizard, "flamethrower", "tackle").holding(item), plain(SNORLAX, "splash"))
        val before = fight(null).play("flamethrower")
        val first = fight("charcoal").play("flamethrower")
        val second = first.state.play("flamethrower")

        assertEquals(1.2, first.dealt().single() / before.dealt().single().toDouble(), 0.02)
        assertEquals(first.dealt(), second.dealt())
        assertEquals(emptyList(), first.all<Item>() + second.all<Item>())
        assertEquals("charcoal", second.mine.heldItem)
        assertEquals(fight(null).play("tackle").dealt(), fight("charcoal").play("tackle").dealt())
    }

    @Test
    fun `a gem powers up the first damaging move of its type and is gone, also after changing`() {
        val team = listOf(plain(charizard, "tackle", "flamethrower").holding("fire-gem"), plain(SQUIRTLE, "splash"))
        val rival = listOf(plain(SNORLAX, "splash"))
        val plain = teams(team.map { it.holding(null) }, rival).play("flamethrower").dealt().single()

        val other = teams(team, rival).play("tackle")
        assertEquals(emptyList(), other.all<Item>())
        val used = other.state.play("flamethrower")

        assertEquals(1.3, used.dealt().single() / plain.toDouble(), 0.02)
        assertEquals(listOf(MoveUsed(me, "flamethrower"), Item(me, charizard, "fire-gem", true)), used.events.take(2))
        assertNull(used.mine.heldItem)
        assertEquals("fire-gem", used.mine.pokemon.heldItem)
        assertEquals(plain, used.state.play("flamethrower").dealt().single())

        val away = BattleEngine.playTurn(used.state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        val back = BattleEngine.playTurn(away, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertNull(back.player.current.heldItem)
        assertEquals(plain, back.play("flamethrower").dealt().single())
    }

    @Test
    fun `an item goes with its Pokemon when it changes`() {
        val team = listOf(plain(charizard, "ember").holding("fire-gem"), plain(SQUIRTLE, "splash").holding("sea-incense"))
        val away = BattleEngine.playTurn(teams(team, listOf(plain(SNORLAX, "splash"))), Action.Switch(1), Action.UseMove("splash"), Unlucky())

        assertEquals("sea-incense", away.mine.heldItem)
        assertEquals("fire-gem", away.state.player.members.first().heldItem)
    }

    @Test
    fun `a gem is not spent on a move that misses, does nothing, is stopped or does no damage`() {
        fun kept(result: TurnResult, item: String) {
            assertEquals(emptyList(), result.all<Item>())
            assertEquals(item, result.mine.heldItem)
        }
        fun fight(move: String, item: String, rival: NewPokemon = plain(SNORLAX, "splash", "protect")) =
            duel(plain(charizard, move).holding(item), rival)

        kept(fight("fire-blast", "fire-gem").play("fire-blast", random = Always(99)), "fire-gem")
        kept(fight("flamethrower", "fire-gem").play("flamethrower", "protect"), "fire-gem")
        kept(fight("earthquake", "ground-gem", plain(charizard, "splash")).play("earthquake"), "ground-gem")
        kept(fight("flamethrower", "fire-gem", able("flash-fire", SNORLAX, "splash")).play("flamethrower"), "fire-gem")
        kept(fight("fake-out", "normal-gem").withPlayer { it.copy(acted = true) }.play("fake-out"), "normal-gem")
        kept(fight("will-o-wisp", "fire-gem").play("will-o-wisp", random = Always(0)), "fire-gem")
    }

    @Test
    fun `a gem powers up every hit of a move`() {
        fun hits(item: String?) =
            duel(plain(68, "double-kick").holding(item), plain(SNORLAX, "splash")).play("double-kick")
        val before = hits(null).dealt()
        val after = hits("fighting-gem")

        assertEquals(2, before.size)
        assertEquals(2, after.dealt().size)
        before.zip(after.dealt()).forEach { (own, boosted) -> assertEquals(1.3, boosted / own.toDouble(), 0.03) }
        assertEquals(1, after.all<Item>().size)
    }

    @Test
    fun `a berry halves the first super effective hit it takes`() {
        fun fight(item: String?) =
            duel(plain(charizard, "tackle").holding(item).copy(moves = listOf("splash")), plain(SQUIRTLE, "water-gun"))
        val whole = fight(null).play("splash", "water-gun").dealt(me).single()
        val first = fight("passho-berry").play("splash", "water-gun")

        assertEquals(whole / 2, first.dealt(me).single())
        val told = first.events.indexOf(Item(me, charizard, "passho-berry", true))
        assertTrue(first.events[told - 1] is MoveUsed && first.events[told + 1] is Damage)
        assertEquals(whole, first.state.play("splash", "water-gun").dealt(me).single())
    }

    @Test
    fun `a berry waits for a super effective hit, but Chilan does not`() {
        fun fight(item: String?, id: Int, move: String) =
            duel(plain(id, "splash").holding(item), plain(charizard, move)).play("splash", move)

        val neutral = fight("occa-berry", SNORLAX, "flamethrower")
        assertEquals("occa-berry", neutral.mine.heldItem)
        assertEquals(fight(null, SNORLAX, "flamethrower").dealt(me), neutral.dealt(me))
        val chilan = fight("chilan-berry", SNORLAX, "tackle")
        assertEquals(fight(null, SNORLAX, "tackle").dealt(me).single() / 2, chilan.dealt(me).single())
        assertNull(chilan.mine.heldItem)
    }

    @Test
    fun `only the first hit of a move is halved by a berry`() {
        fun fight(item: String?) =
            duel(plain(SNORLAX, "splash").holding(item), plain(charizard, "double-kick")).play("splash", "double-kick")
        val (first, second) = fight(null).dealt(me)

        assertEquals(listOf(first / 2, second), fight("chople-berry").dealt(me))
    }

    @Test
    fun `items do nothing to fixed damage, knockouts, confusion nor Struggle`() {
        fun same(player: NewPokemon, item: String, move: String, rival: NewPokemon = plain(SNORLAX, "splash"), change: (Combatant) -> Combatant = { it }) {
            fun play(held: String?) =
                duel(player.holding(held), rival).withPlayer(change).play(move, rival.moves.first(), Always(0))
            val with = play(item)
            assertEquals(play(null).events, with.events, "$item with $move")
            assertEquals(item, with.mine.heldItem)
        }
        same(plain(charizard, "super-fang"), "normal-gem", "super-fang")
        same(plain(charizard, "seismic-toss"), "black-belt", "seismic-toss")
        same(plain(charizard, "fissure"), "ground-gem", "fissure", plain(SQUIRTLE, "splash"))
        same(plain(GASTLY, "splash"), "kasib-berry", "splash", plain(charizard, "night-shade"))
        same(plain(charizard, "tackle"), "normal-gem", "tackle") { it.copy(confusion = 3) }
        same(plain(charizard, "tackle"), "chilan-berry", "tackle") { it.copy(confusion = 3) }
        listOf("silk-scarf", "normal-gem").forEach { item ->
            same(plain(charizard, "tackle"), item, BattleConfig.STRUGGLE) {
                it.copy(moves = it.moves.map { move -> move.copy(pp = 0) })
            }
        }
        same(plain(SNORLAX, "splash"), "chilan-berry", "splash", plain(charizard, "super-fang"))
    }

    @Test
    fun `Lax Incense takes a tenth off the accuracy of the moves aimed at it`() {
        val state = duel(plain(charizard, "tackle"), plain(SNORLAX, "splash").holding("lax-incense"))
        val (own, other) = state.player.current to state.rival.current
        fun chance(move: String, attacker: Combatant = own, target: Combatant = other) =
            hitChance(Pokedex.move(move), attacker, target)

        assertEquals(89, chance("tackle"))
        assertEquals(100, chance("tackle", other, own))
        assertNull(chance("swift"))
        assertEquals(30, chance("fissure"))
        assertFalse(state.play("tackle", random = Always(89)).all<BattleEvent.Missed>().isEmpty())
    }

    @Test
    fun `Full Incense goes last among the moves of its priority`() {
        val moves = arrayOf("tackle", "quick-attack")
        val state = duel(plain(charizard, *moves).holding("full-incense"), plain(GEODUDE, *moves))
        fun first(own: String, other: String, from: BattleState = state) =
            from.play(own, other).all<MoveUsed>().first().side

        assertEquals(foe, first("tackle", "tackle"))
        assertEquals(foe, first("quick-attack", "quick-attack"))
        assertEquals(me, first("quick-attack", "tackle"))
        assertEquals(foe, first("tackle", "quick-attack"))
        // With both, the faster one again
        assertEquals(me, first("tackle", "tackle", state.withRival { it.copy(heldItem = "full-incense") }))
        assertEquals(me, first("tackle", "tackle", state.withPlayer { it.copy(heldItem = null) }))
    }

    @Test
    fun `Full Incense does not hold back who changes`() {
        val team = listOf(plain(charizard, "tackle").holding("full-incense"), plain(SQUIRTLE, "splash"))
        val turn = BattleEngine.playTurn(
            teams(team, listOf(plain(GEODUDE, "quick-attack"))),
            Action.Switch(1),
            Action.UseMove("quick-attack"),
            Unlucky(),
        )
        assertTrue(turn.events.first() is BattleEvent.Switched)
    }

    @Test
    fun `a gem and a berry may go off with the same hit, the gem first`() {
        val result = duel(plain(charizard, "flamethrower").holding("fire-gem"), plain(BULBASAUR, "splash").holding("occa-berry"))
            .play("flamethrower")

        assertEquals(
            listOf(Item(me, charizard, "fire-gem", true), Item(foe, BULBASAUR, "occa-berry", true)),
            result.all<Item>(),
        )
    }

    @Test
    fun `Future Sight counts the item of who is out, spends no gem and may be halved by a berry`() {
        fun strike(own: String?, other: String? = null, away: Boolean = false): Pair<Int, BattleState> {
            val team = listOf(plain(SNORLAX, "future-sight", "splash").holding(own), plain(SQUIRTLE, "splash"))
            var state = teams(team, listOf(plain(89, "splash").holding(other))).play("future-sight").state
            if (away) {
                state = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
            } else {
                state = state.play("splash").state
            }
            val last = state.play("splash")
            return last.dealt().single() to last.state
        }
        val (plain) = strike(null)
        assertNotEquals(plain, strike("twisted-spoon").first)
        assertEquals(plain, strike("twisted-spoon", away = true).first)
        val (spared, after) = strike("psychic-gem")
        assertEquals(plain, spared)
        assertEquals("psychic-gem", after.player.current.heldItem)
        assertEquals(plain / 2, strike(null, "payapa-berry").first)
    }

    @Test
    fun `the item of the rival is only told once it has gone off`() {
        val state = duel(plain(charizard, "tackle").holding("charcoal"), plain(SNORLAX, "splash").holding("metal-coat"))
        fun told(state: BattleState, side: SideId) = state.team(side).toResponse(state, side).members.single().heldItem

        assertEquals("charcoal", told(state, me))
        assertNull(told(state, foe))
        assertNull(told(state.play("tackle").state, foe))

        val turn = BattleTurn(state, Unlucky())
        turn.activateItem(foe, spent = false)
        assertEquals("metal-coat", told(turn.state, foe))
        turn.activateItem(foe, spent = true)
        assertNull(told(turn.state, foe))
    }

    @Test
    fun `a battle saved halfway keeps what is spent, and one from before the items goes on`() {
        val used = duel(plain(charizard, "flamethrower").holding("fire-gem"), plain(SNORLAX, "splash")).play("flamethrower").state
        val reloaded = Json.decodeFromString<BattleState>(Json.encodeToString(used))
        assertEquals(used, reloaded)
        assertNull(reloaded.player.current.heldItem)

        val old = duel(plain(charizard, "flamethrower"), plain(SNORLAX, "splash"))
        val saved = Json.encodeToString(old)
        assertFalse("heldItem" in saved || "itemSeen" in saved)
        assertEquals(old.play("flamethrower"), Json.decodeFromString<BattleState>(saved).play("flamethrower"))
    }

    @Test
    fun `an item is told to each player from their own side`() {
        val event = Item(me, charizard, "fire-gem", true)
        assertEquals(event.copy(side = foe), event.mirrored())
    }
}
