package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Effectiveness
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.battle.BattleEvent.RoomChanged
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val MEW = 151
private const val GENGAR = 94
private const val GOLEM = 76

class ItemMovesTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private fun TurnResult.moved() = all<ItemMoved>().map { Triple(it.side, it.item, it.fate) }
    private fun TurnResult.taken(side: SideId) =
        all<Damage>().filter { it.side == side && it.source == DamageSource.MOVE }.sumOf { it.amount }
    private val TurnResult.hands get() = mine.heldItem to theirs.heldItem

    /** A Snorlax, which is slower, that holds [own] and knows [moves] against a Mew that holds [other] */
    private fun meeting(own: String?, other: String?, vararg moves: String, ability: String = NO_ABILITY) =
        duel(plain(SNORLAX, *moves).holding(own), able(ability, MEW, "splash", "tackle", "recover").holding(other))

    private fun swap(own: String?, other: String?, ability: String = NO_ABILITY) =
        meeting(own, other, "trick", "tackle", ability = ability).play("trick")

    @Test
    fun `Knock Off hits half as hard again and leaves its target without the item for good`() {
        val bare = meeting(null, null, "knock-off").play("knock-off")
        val hit = meeting(null, "leftovers", "knock-off").play("knock-off")

        assertEquals(listOf(Triple(foe, "leftovers", ItemFate.REMOVED)), hit.moved())
        assertTrue(hit.taken(foe) in bare.taken(foe) * 145 / 100..bare.taken(foe) * 155 / 100)
        assertEquals(emptyList(), bare.moved())
        assertNull(hit.theirs.heldItem)
        assertNull(hit.theirs.usedItem)
        // The leftovers no longer heal it at the end of that turn
        assertEquals(emptyList(), hit.all<Heal>())
        assertEquals(bare.taken(foe), hit.state.play("knock-off").taken(foe))
    }

    @Test
    fun `Sticky Hold keeps the item from everything that takes it, but not once it has fainted nor from a Mold Breaker`() {
        for (move in listOf("knock-off", "thief", "covet", "trick", "switcheroo", "corrosive-gas")) {
            val turn = meeting(null, "leftovers", move, ability = "sticky-hold").play(move)
            assertEquals("leftovers", turn.theirs.heldItem, move)
            assertTrue(Ability(foe, MEW, "sticky-hold") in turn.events, move)
            assertTrue(MessageKey.ITEM_KEPT in turn.told(foe), move)
        }
        for (move in listOf("bug-bite", "pluck", "incinerate")) {
            assertEquals("oran-berry", meeting(null, "oran-berry", move, ability = "sticky-hold").play(move).theirs.heldItem, move)
        }
        val state = meeting(null, "leftovers", "thief", ability = "sticky-hold")
        val last = teams(listOf(plain(SNORLAX, "thief")), listOf(state.rival.current.pokemon, plain(MEW, "splash")))
            .withRival { it.copy(hp = 1) }.play("thief")
        assertEquals("leftovers", last.mine.heldItem)
        val broken = duel(able("mold-breaker", SNORLAX, "thief"), able("sticky-hold", MEW, "splash").holding("leftovers"))
        assertEquals("leftovers" to null, broken.play("thief").hands)
    }

    @Test
    fun `Thief and Covet only steal with empty hands, and what is stolen works for its new holder`() {
        for (move in listOf("thief", "covet")) {
            val stolen = meeting(null, "leftovers", move).withPlayer { it.copy(hp = 50) }.play(move)
            assertEquals(ItemMoved(me, SNORLAX, "leftovers", ItemFate.STOLEN, emptied = foe), stolen.all<ItemMoved>().single())
            assertEquals("leftovers" to null, stolen.hands)
            assertEquals(ItemOwner(foe, 0), stolen.mine.itemOwner)
            assertTrue(stolen.mine.itemSeen)
            assertEquals(listOf(me), stolen.all<Heal>().map { it.side })

            assertEquals("charcoal" to "leftovers", meeting("charcoal", "leftovers", move).play(move).hands)
            assertEquals(emptyList(), meeting(null, null, move).play(move).moved())
        }
        // A gem has just been in its hands
        assertEquals(null to "leftovers", meeting("dark-gem", "leftovers", "thief").play("thief").hands)
        // The balloon bursts before it can be taken
        assertEquals(null to null, meeting(null, "air-balloon", "thief").play("thief").hands)
    }

    @Test
    fun `Trick and Switcheroo swap both items, give away the only one and fail with none`() {
        for (move in listOf("trick", "switcheroo")) {
            val both = meeting("iron-ball", "leftovers", move).play(move)
            assertEquals("leftovers" to "iron-ball", both.hands)
            assertEquals(
                listOf(Triple(me, "leftovers", ItemFate.SWAPPED), Triple(foe, "iron-ball", ItemFate.SWAPPED)),
                both.moved(),
            )
            assertTrue(both.all<ItemMoved>().none { it.emptied != null })
            // Swapped back, each one has its own again
            val back = both.state.play(move)
            assertEquals("iron-ball" to "leftovers", back.hands)
            assertEquals(null to null, back.mine.itemOwner to back.theirs.itemOwner)
        }
        val given = swap("iron-ball", null)
        assertEquals(ItemMoved(foe, MEW, "iron-ball", ItemFate.SWAPPED, emptied = me), given.all<ItemMoved>().single())
        assertEquals(null to "iron-ball", given.hands)
        assertEquals("leftovers" to null, swap(null, "leftovers").hands)
        assertTrue(swap(null, null).failed())
        // Its own Sticky Hold does not keep it from giving
        assertEquals("leftovers" to "iron-ball", duel(able("sticky-hold", SNORLAX, "trick").holding("iron-ball"), plain(MEW, "splash").holding("leftovers")).play("trick").hands)
    }

    @Test
    fun `losing a choice item frees its holder, and who gets it is tied by the next move it uses`() {
        val state = meeting("choice-scarf", "leftovers", "trick", "tackle")
        val swapped = state.play("trick")
        assertNull(swapped.mine.tiedTo)
        assertNull(swapped.theirs.tiedTo)
        assertEquals(listOf("trick", "tackle"), swapped.state.usableMoves(me).map { it.id })
        assertEquals(3, swapped.state.usableMoves(foe).size)
        val used = swapped.state.play("tackle", "tackle")
        assertEquals("tackle", used.theirs.tiedTo)
        // The same one comes back and it is not tied by what it did before
        val tied = meeting("choice-scarf", "choice-scarf", "trick", "tackle").play("trick", "tackle")
        assertEquals("choice-scarf" to "choice-scarf", tied.hands)
        assertNull(tied.mine.tiedTo)
        // Faster with it, it had already used its move
        assertNull(tied.theirs.tiedTo)
    }

    @Test
    fun `Bestow gives what it holds to who has nothing, also through a Protect`() {
        val given = meeting("leftovers", null, "bestow").play("bestow")
        assertEquals(Triple(foe, "leftovers", ItemFate.GIVEN), given.moved().single())
        assertEquals(null to "leftovers", given.hands)
        assertTrue(meeting("leftovers", "charcoal", "bestow").play("bestow").failed())
        assertTrue(meeting(null, null, "bestow").play("bestow").failed())
        val guarded = duel(plain(SNORLAX, "bestow").holding("leftovers"), plain(MEW, "protect")).play("bestow", "protect")
        assertEquals("leftovers", guarded.theirs.heldItem)
    }

    @Test
    fun `Corrosive Gas melts an item that cannot be had back, and fails with none`() {
        val melted = meeting(null, "leftovers", "corrosive-gas").play("corrosive-gas")
        assertEquals(Triple(foe, "leftovers", ItemFate.CORRODED), melted.moved().single())
        assertNull(melted.theirs.heldItem)
        assertNull(melted.theirs.usedItem)
        val failed = meeting(null, null, "corrosive-gas").play("corrosive-gas")
        assertTrue(failed.failed())
        assertTrue(failed.theirs.itemSeen)
    }

    @Test
    fun `an Embargo stops the item for five turns without taking it`() {
        val state = meeting(null, "leftovers", "embargo", "splash").withRival { it.copy(hp = 10) }
        var turn = state.play("embargo")
        assertTrue(MessageKey.EMBARGOED in turn.told(foe))
        repeat(3) {
            assertEquals(emptyList(), turn.all<Heal>())
            assertEquals("leftovers", turn.theirs.heldItem)
            assertTrue(turn.state.play("embargo").failed())
            turn = turn.state.play("splash")
        }
        turn = turn.state.play("splash")
        assertTrue(MessageKey.EMBARGO_ENDED in turn.told(foe))
        assertEquals(1, turn.state.play("splash").all<Heal>().size)
        // It ends when its target leaves
        assertEquals(0, state.play("embargo").theirs.recalled().embargo)
    }

    @Test
    fun `a berry waits for the end of the Embargo`() {
        var turn = meeting(null, "sitrus-berry", "embargo", "splash").withRival { it.copy(hp = 10) }.also {
            assertEquals("sitrus-berry", it.rival.current.heldItem)
        }.let { it.copy(rival = it.rival.with(it.rival.current.copy(embargo = 2))) }.play("splash")
        assertEquals("sitrus-berry", turn.theirs.heldItem)
        turn = turn.state.play("splash")
        assertNull(turn.theirs.heldItem)
        assertEquals("sitrus-berry", turn.theirs.spentItem)
    }

    @Test
    fun `Magic Room stops every item for five turns, also those of who comes out, and closes if used again`() {
        val state = teams(
            listOf(plain(charizard, "magic-room", "splash").holding("choice-scarf"), plain(SNORLAX, "splash").holding("iron-ball")),
            listOf(plain(MEW, "splash").holding("leftovers")),
        ).withRival { it.copy(hp = 10) }
        val opened = state.play("magic-room")
        assertTrue(RoomChanged(Room.MAGIC_ROOM, FieldPhase.START) in opened.events)
        assertEquals(emptyList(), opened.all<Heal>())
        assertEquals("choice-scarf" to "leftovers", opened.hands)
        // Neither faster nor tied by its scarf
        assertEquals(opened.mine.stats.speed, opened.mine.speed())
        assertEquals(2, opened.state.usableMoves(me).size)

        val out = BattleEngine.playTurn(opened.state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(out.mine.stats.speed, out.mine.speed())
        val closed = opened.state.play("magic-room")
        assertTrue(RoomChanged(Room.MAGIC_ROOM, FieldPhase.END) in closed.events)
        assertEquals(1, closed.all<Heal>().size)

        var last = opened
        repeat(4) { last = last.state.play("splash") }
        assertTrue(RoomChanged(Room.MAGIC_ROOM, FieldPhase.END) in last.events)
        assertFalse(Volatile.SPELLBOUND in last.mine.volatiles)
    }

    @Test
    fun `what a battle gives and an Everstone count even if the item is stopped`() {
        val stopped = { it: Combatant -> it.copy(embargo = 5) }
        val coin = battle(plain(SNORLAX, "splash").holding("amulet-coin"), plain(MEW, "splash")).withPlayer(stopped)
        assertTrue(coin.play("splash").state.prizeDoubled)
        val egg = combatant(plain(SNORLAX, "splash").holding("lucky-egg"))
        assertEquals(ExperienceMultipliers().with(egg), ExperienceMultipliers().with(stopped(egg)))
        fun evolves(item: String?): Boolean {
            val turn = BattleTurn(duel(pokemon(CHARMANDER, 20, "splash").holding(item)).withPlayer(stopped).copy(levelledUp = setOf(0)), Unlucky())
            turn.evolve(me)
            return turn.events.isNotEmpty()
        }
        assertTrue(evolves(null))
        assertFalse(evolves("everstone"))
    }

    @Test
    fun `a stopped item changes nothing of a turn, whichever it is`() {
        fun turn(item: String?) = meeting(item, item, "tackle").let {
            it.withPlayer { own -> own.copy(embargo = 4) }.withRival { own -> own.copy(embargo = 4) }
        }.play("tackle", "tackle", Random(3))
        val bare = turn(null).events
        HeldItemCatalog.ITEMS.forEach { assertEquals(bare, turn(it.id).events, it.id) }
    }

    @Test
    fun `every item has the power it is thrown with, but for those that cannot be`() {
        val without = HeldItemCatalog.ITEMS.map { it.id }.filter { thrownPower(it) == null }
        assertEquals(TYPES.map { "$it-gem" }.toSet() + setOf("rusted-sword", "rusted-shield"), without.toSet())
        assertEquals(listOf(10, 90, 130, 30, 70, 50), listOf("oran-berry", "iron-plate", "iron-ball", "everstone", "burn-drive", "fire-memory").map(::thrownPower))
        val berries = HeldItemCatalog.ITEMS.map { it.id }.filter(HeldItemCatalog::isBerry)
        assertTrue(berries.all { giftOf(it) != null })
        assertNull(giftOf("leftovers"))
    }

    @Test
    fun `Fling throws the item away with its own power, and fails with none that can be thrown`() {
        val thrown = meeting("iron-ball", null, "fling").play("fling")
        assertEquals(ItemMoved(me, SNORLAX, "iron-ball", ItemFate.THROWN, emptied = me), thrown.all<ItemMoved>().single())
        assertNull(thrown.mine.heldItem)
        assertEquals("iron-ball", thrown.mine.spentItem)
        assertTrue(thrown.taken(foe) > meeting("oran-berry", null, "fling").play("fling").taken(foe) * 5)
        for (item in listOf(null, "dark-gem")) {
            val failed = meeting(item, null, "fling").play("fling")
            assertTrue(failed.failed())
            assertEquals(item, failed.mine.heldItem)
        }
        assertTrue(meeting("iron-ball", null, "fling").withPlayer { it.copy(embargo = 3) }.play("fling").failed())
        // It is lost even if it is stopped
        val guarded = duel(plain(SNORLAX, "fling").holding("iron-ball"), plain(MEW, "protect")).play("fling", "protect")
        assertEquals(0, guarded.taken(foe))
        assertNull(guarded.mine.heldItem)
    }

    @Test
    fun `what is thrown does its thing to who it hits`() {
        fun at(item: String, ability: String = NO_ABILITY, change: (Combatant) -> Combatant = { it }) =
            meeting(item, null, "fling", ability = ability).withRival(change).play("fling", "tackle")
        val statuses = mapOf(
            "flame-orb" to Status.BURN, "toxic-orb" to Status.BAD_POISON, "light-ball" to Status.PARALYSIS, "poison-barb" to Status.POISON,
        )
        for ((item, status) in statuses) {
            assertEquals(status, at(item).theirs.status, item)
            assertNull(at(item, "shield-dust").theirs.status, item)
        }
        val healed = at("sitrus-berry") { it.copy(hp = 100) }
        assertEquals(healed.theirs.stats.hp / 4, healed.all<Heal>().single().amount)
        assertTrue(healed.theirs.ateBerry)
        assertFalse(healed.mine.ateBerry)
        assertEquals(emptyMap(), at("white-herb") { it.copy(stages = mapOf(Stat.ATTACK to -2)) }.theirs.stages)
        assertEquals(0, at("mental-herb") { it.copy(tauntTurns = 2) }.theirs.tauntTurns)
        // Faster, so that it can still flinch
        val scared = duel(plain(charizard, "fling").holding("kings-rock"), plain(SNORLAX, "tackle")).play("fling", "tackle")
        assertTrue(MessageKey.FLINCHED in scared.told(foe))
        // Nobody rises from the ground once its balloon has been thrown
        val grounded = duel(plain(SNORLAX, "fling").holding("air-balloon"), plain(MEW, "earthquake")).play("fling", "earthquake")
        assertEquals(0, grounded.taken(me))
        assertTrue(grounded.state.play("fling", "earthquake").taken(me) > 0)
    }

    @Test
    fun `Natural Gift takes the type and the power of the berry, which is gone but not eaten`() {
        val gift = duel(plain(SNORLAX, "natural-gift").holding("passho-berry"), plain(GEODUDE, "splash")).play("natural-gift")
        assertEquals(Triple(me, "passho-berry", ItemFate.OFFERED), gift.moved().single())
        assertEquals(4.0, gift.all<Effectiveness>().single().multiplier)
        assertNull(gift.mine.heldItem)
        assertFalse(gift.mine.ateBerry)
        assertEquals("passho-berry", gift.mine.usedItem?.item)
        assertTrue(meeting("leftovers", null, "natural-gift").play("natural-gift").failed())
        // The type also counts for who is hit
        assertEquals(1, duel(plain(SNORLAX, "natural-gift").holding("iapapa-berry"), able("justified", MEW, "splash")).play("natural-gift").theirs.stage(Stat.ATTACK))
    }

    @Test
    fun `Recycle has back the last item spent, once`() {
        val state = meeting("sitrus-berry", null, "recycle", "splash").withPlayer { it.copy(hp = it.stats.hp / 2) }.play("splash").state
        assertEquals("sitrus-berry", state.player.current.spentItem)
        val healthy = state.withPlayer { it.copy(hp = it.stats.hp) }.play("recycle")
        assertEquals(Triple(me, "sitrus-berry", ItemFate.RECYCLED), healthy.moved().single())
        assertEquals("sitrus-berry" to null, healthy.mine.heldItem to healthy.mine.spentItem)
        assertTrue(healthy.state.play("recycle").failed())
        // In need, it eats it again at once
        val again = state.withPlayer { it.copy(hp = 10) }.play("recycle")
        assertEquals(listOf("sitrus-berry"), again.all<Item>().map { it.item })
        assertTrue(meeting(null, null, "recycle").play("recycle").failed())
        // Neither what was knocked off nor a burst balloon
        val lost = duel(plain(SNORLAX, "recycle").holding("leftovers"), plain(MEW, "knock-off", "splash")).play("recycle", "knock-off")
        assertTrue(lost.state.play("recycle").failed())
        val burst = duel(plain(SNORLAX, "recycle", "splash").holding("air-balloon"), plain(MEW, "tackle", "splash")).play("splash", "tackle")
        assertEquals("air-balloon", burst.mine.spentItem)
        assertTrue(burst.state.play("recycle").failed())
    }

    @Test
    fun `Poltergeist needs an item in front, which it reveals even under an Embargo`() {
        val hit = meeting(null, "leftovers", "poltergeist").withRival { it.copy(embargo = 3) }.play("poltergeist", random = Always(50))
        assertEquals(Triple(foe, "leftovers", ItemFate.REVEALED), hit.moved().single())
        assertTrue(hit.taken(foe) > 0)
        assertTrue(hit.theirs.itemSeen)
        assertEquals("leftovers", hit.theirs.heldItem)
        assertTrue(meeting(null, null, "poltergeist").play("poltergeist").failed())
    }

    @Test
    fun `Acrobatics is twice as strong with empty hands, also when a gem has just left them`() {
        fun dealt(item: String?) = meeting(item, null, "acrobatics").play("acrobatics").taken(foe)
        assertTrue(dealt(null) in dealt("leftovers") * 19 / 10..dealt("leftovers") * 21 / 10)
        assertTrue(dealt("flying-gem") > dealt(null) * 12 / 10)
        // A stopped item is still in its hands
        val stopped = meeting("leftovers", null, "acrobatics").withPlayer { it.copy(embargo = 3) }.play("acrobatics")
        assertEquals(dealt("leftovers"), stopped.taken(foe))
    }

    @Test
    fun `Bug Bite and Pluck eat the berry in front and Incinerate burns it, gems too`() {
        for (move in listOf("bug-bite", "pluck")) {
            val bite = meeting(null, "sitrus-berry", move).withPlayer { it.copy(hp = 20) }.play(move)
            assertEquals(ItemMoved(me, SNORLAX, "sitrus-berry", ItemFate.EATEN, emptied = foe), bite.all<ItemMoved>().single())
            assertEquals(listOf(me), bite.all<Heal>().map { it.side })
            assertTrue(bite.mine.ateBerry)
            assertFalse(bite.theirs.ateBerry)
            assertNull(bite.theirs.usedItem)
            assertEquals("leftovers", meeting(null, "leftovers", move).play(move).theirs.heldItem)
            // Before it can answer to the hit
            assertEquals(emptyList(), meeting(null, "jaboca-berry", move).play(move).all<Item>())
        }
        for (item in listOf("sitrus-berry", "fire-gem")) {
            val burnt = meeting(null, item, "incinerate").play("incinerate")
            assertEquals(Triple(foe, item, ItemFate.BURNED), burnt.moved().single())
            assertNull(burnt.theirs.heldItem)
        }
        assertEquals("leftovers", meeting(null, "leftovers", "incinerate").play("incinerate").theirs.heldItem)
        // Those of its type are eaten to soften the hit
        assertEquals(emptyList(), duel(plain(SNORLAX, "incinerate"), plain(1, "splash").holding("occa-berry")).play("incinerate").moved())
    }

    @Test
    fun `Belch can only be chosen after having eaten a berry, whoever it was from`() {
        val hungry = meeting(null, "sitrus-berry", "belch", "bug-bite")
        assertEquals(BlockReason.BERRY, hungry.blockOf(me, "belch")?.reason)
        val fed = hungry.play("bug-bite").state
        assertNull(fed.blockOf(me, "belch"))
        assertTrue(fed.play("belch", random = Always(50)).taken(foe) > 0)
        // It lasts for the whole battle
        assertTrue(fed.player.current.recalled().ateBerry)
    }

    @Test
    fun `Stuff Cheeks eats the berry at once for two stages of Defense`() {
        val fed = meeting("sitrus-berry", null, "stuff-cheeks").withPlayer { it.copy(hp = it.stats.hp * 3 / 4) }.play("stuff-cheeks")
        assertEquals(listOf(StatChanged(me, Stat.DEFENSE, 2, 2)), fed.all<StatChanged>())
        assertEquals(1, fed.all<Heal>().size)
        assertNull(fed.mine.heldItem)
        assertEquals(BlockReason.BERRY, meeting("leftovers", null, "stuff-cheeks").blockOf(me, "stuff-cheeks")?.reason)
        val full = meeting("sitrus-berry", null, "stuff-cheeks").withPlayer { it.copy(stages = mapOf(Stat.DEFENSE to 6)) }.play("stuff-cheeks")
        assertTrue(full.failed())
        assertEquals("sitrus-berry", full.mine.heldItem)
    }

    @Test
    fun `Teatime makes everybody eat, whatever stops them from doing it by themselves`() {
        val tea = duel(able("unnerve", SNORLAX, "teatime").holding("liechi-berry"), able("unnerve", MEW, "protect").holding("sitrus-berry"))
            .withRival { it.copy(hp = 200) }.play("teatime", "protect")
        assertEquals(listOf(me to "liechi-berry", foe to "sitrus-berry"), tea.all<Item>().map { it.side to it.item })
        assertEquals(1, tea.mine.stage(Stat.ATTACK))
        assertEquals(null to null, tea.hands)
        assertTrue(meeting("leftovers", null, "teatime").play("teatime").failed())
        // Not under the ground, but its user still has its own
        val alone = duel(plain(SNORLAX, "teatime").holding("oran-berry"), plain(charizard, "dig").holding("oran-berry")).play("teatime", "dig")
        assertEquals(listOf(me), alone.all<Item>().map { it.side })
    }

    @Test
    fun `any berry can be eaten out of its time`() {
        for (berry in HeldItemCatalog.ITEMS.map { it.id }.filter(HeldItemCatalog::isBerry)) {
            val well = meeting(berry, null, "stuff-cheeks").play("stuff-cheeks")
            assertEquals(berry, well.mine.spentItem)
            assertTrue(well.mine.ateBerry, berry)
            val worn = meeting(berry, null, "stuff-cheeks")
                .withPlayer { it.copy(hp = 1, stages = Stat.entries.associateWith { 6 } - Stat.DEFENSE) }
            assertNull(worn.play("stuff-cheeks").mine.heldItem, berry)
        }
    }

    @Test
    fun `a Metronome starts again when it changes hands`() {
        val kept = meeting("metronome", null, "tackle").play("tackle")
        assertEquals(1, kept.mine.insisting?.times)
        val swapped = duel(plain(SNORLAX, "tackle").holding("metronome"), plain(MEW, "trick", "splash").holding("metronome")).play("tackle", "splash").state.play("tackle", "trick")
        // Mew is faster, so the first use is the one after the swap
        assertEquals(1, swapped.mine.insisting?.times)
        assertNull(duel(plain(SNORLAX, "tackle").holding("metronome"), plain(MEW, "knock-off")).play("tackle", "knock-off").mine.insisting)
    }

    @Test
    fun `an Eject Pack that has just been taken does not go off`() {
        val state = teams(listOf(plain(charizard, "knock-off")), listOf(able("weak-armor", MEW, "splash").holding("eject-pack"), plain(SNORLAX, "splash")))
        val turn = state.play("knock-off")
        assertEquals(MEW, turn.theirs.pokemon.pokemonId)
        assertEquals(emptyList(), turn.all<Item>())
    }

    @Test
    fun `the berries of the player are only lost when its own team uses them up`() {
        fun lost(turn: TurnResult) = turn.state.berriesEaten()
        val state = meeting("sitrus-berry", null, "fling", "natural-gift", "stuff-cheeks", "splash")
        for (move in listOf("fling", "natural-gift", "stuff-cheeks")) assertEquals(mapOf(0 to "sitrus-berry"), lost(state.play(move)), move)
        assertEquals(emptyMap(), lost(state.play("splash")))
        for (move in listOf("bug-bite", "incinerate", "knock-off", "thief", "trick", "corrosive-gas")) {
            val taken = duel(plain(GEODUDE, "splash").holding("sitrus-berry"), plain(MEW, move)).play("splash", move)
            assertNull(taken.mine.heldItem, move)
            assertEquals(emptyMap(), lost(taken), move)
        }
        // That of the rival costs nothing
        assertEquals(emptyMap(), lost(meeting(null, "sitrus-berry", "bug-bite").play("bug-bite")))
        // Its own one, eaten by it after having been swapped, does
        val back = duel(plain(SNORLAX, "trick", "bug-bite").holding("sitrus-berry"), plain(MEW, "splash")).play("trick")
        assertEquals(mapOf(0 to "sitrus-berry"), lost(back.state.play("bug-bite")))
    }

    @Test
    fun `only what was of a wild Pokemon is kept`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        fun robbed(rules: BattleRules) = teams(listOf(plain(SNORLAX, "thief")), listOf(plain(MEW, "splash").holding("leftovers")), rules).play("thief").state
        assertEquals(listOf(0 to "leftovers"), robbed(wild).spoils())
        assertEquals(emptyList(), robbed(TRAINER).spoils())
        assertEquals(emptyList(), teams(listOf(plain(SNORLAX, "splash").holding("leftovers")), listOf(plain(MEW, "splash")), wild).spoils())
    }

    @Test
    fun `a battle saved before the items changed hands goes on, with its berry already paid`() {
        val before = meeting("sitrus-berry", null, "splash").withPlayer { it.copy(heldItem = null, spentItem = "sitrus-berry") }.copy(eatenBerries = null)
        val saved = Json.encodeToString(before)
        assertFalse("eatenBerries" in saved || "usedItem" in saved)
        val loaded = Json.decodeFromString<BattleState>(saved).withBerries()
        assertEquals(setOf(0) to setOf(0), loaded.eatenBerries to loaded.paidBerries)
        assertEquals(mapOf(0 to "sitrus-berry"), loaded.play("splash").state.berriesEaten())
        val played = meeting("iron-ball", "leftovers", "trick").play("trick").state
        assertEquals(played, Json.decodeFromString<BattleState>(Json.encodeToString(played)))
    }

    @Test
    fun `between two people nobody holds anything, and these moves only fail or hit`() {
        for (move in ITEM_MOVES + listOf(TEATIME, FLING, NATURAL_GIFT, POLTERGEIST, BELCH, "thief", "knock-off", "acrobatics", MAGIC_ROOM)) {
            val state = teams(listOf(plain(SNORLAX, move)), listOf(plain(MEW, "splash")), versusRules(experience = false))
            val turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove(move), foe to Action.UseMove("splash")), Unlucky())
            assertEquals(emptyList(), turn.all<ItemMoved>() + turn.all<Item>(), move)
        }
        val moved = ItemMoved(me, SNORLAX, "leftovers", ItemFate.STOLEN, emptied = foe)
        assertEquals(ItemMoved(foe, SNORLAX, "leftovers", ItemFate.STOLEN, emptied = me), moved.mirrored())
    }

    /** What the rival, a Golem that holds [own], does against a Snorlax that holds [other], which it may have [seen] */
    private fun chosen(own: String?, other: String?, vararg moves: String, seen: Boolean = true, change: (Combatant) -> Combatant = { it }): Set<String> {
        val state = teams(listOf(plain(SNORLAX, "splash").holding(other)), listOf(plain(GOLEM, *moves).holding(own)), BattleRules(OpponentKind.TRAINER, Difficulty.HARD))
            .withPlayer { it.copy(itemSeen = seen) }.withRival(change)
        return (0..30).map { (BattleAi.action(state, Random(it)) as Action.UseMove).move }.toSet()
    }

    @Test
    fun `the rival takes what it has seen and does not go after what is not there`() {
        assertEquals(setOf("knock-off"), chosen(null, "leftovers", "knock-off", "strength"))
        assertEquals(setOf("strength"), chosen(null, "leftovers", "knock-off", "strength", seen = false))
        assertEquals(setOf("thief"), chosen(null, "leftovers", "thief", "strength"))
        // Known to have nothing, or not known to have anything
        assertEquals(setOf("strength"), chosen(null, null, "thief", "strength"))
        assertEquals(setOf("strength"), chosen(null, "leftovers", "thief", "strength", seen = false))
        assertEquals(setOf("strength"), chosen("charcoal", "leftovers", "thief", "strength"))
        assertTrue("trick" in chosen(null, "leftovers", "trick", "tackle"))
        assertTrue("trick" in chosen("iron-ball", null, "trick", "tackle"))
        assertFalse("trick" in chosen(null, null, "trick", "tackle"))
        assertFalse("trick" in chosen("leftovers", "charcoal", "trick", "tackle"))
        assertTrue("embargo" in chosen(null, "leftovers", "embargo", "tackle"))
        assertFalse("embargo" in chosen(null, null, "embargo", "tackle"))
        assertFalse("recycle" in chosen(null, null, "recycle", "tackle"))
        assertTrue("recycle" in chosen(null, null, "recycle", "tackle") { it.copy(usedItem = UsedItem("sitrus-berry", ItemOwner(foe, 0), 1)) })
    }

    @Test
    fun `the rival knows how strong what it holds is`() {
        assertEquals(setOf("fling"), chosen("iron-ball", null, "fling", "tackle"))
        assertEquals(setOf("tackle"), chosen("oran-berry", null, "fling", "tackle"))
        assertEquals(setOf("tackle"), chosen(null, null, "fling", "tackle"))
        assertEquals(setOf("natural-gift"), chosen("figy-berry", null, "natural-gift", "tackle"))
        assertEquals(setOf("acrobatics"), chosen(null, null, "acrobatics", "strength"))
        assertEquals(setOf("strength"), chosen("leftovers", null, "acrobatics", "strength"))
        assertEquals(setOf("tackle"), chosen(null, null, "poltergeist", "tackle"))
    }

    @Test
    fun `Poltergeist does nothing to who no Ghost move reaches`() {
        val turn = duel(plain(GENGAR, "poltergeist"), plain(SNORLAX, "splash").holding("leftovers")).play("poltergeist", random = Always(50))
        assertEquals(0, turn.taken(foe))
        assertTrue(MessageKey.NO_EFFECT in turn.told(foe))
        assertFalse(turn.theirs.itemSeen)
    }
}
