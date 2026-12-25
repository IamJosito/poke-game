package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.captures.NewPokemon
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val MEW = 151

class ItemAbilitiesTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private val TurnResult.used get() = all<Item>().map { it.side to it.item }

    @Test
    fun `Gluttony eats at half its HP the berries the others keep for a quarter`() {
        for (berry in listOf("figy-berry", "liechi-berry", "lansat-berry", "starf-berry", "micle-berry", "custap-berry")) {
            fun ate(ability: String, part: Int) = duel(able(ability, SNORLAX, "splash").holding(berry))
                .withPlayer { it.copy(hp = it.stats.hp / part) }.play("splash").used.isNotEmpty()
            assertTrue(ate("gluttony", 2), berry)
            assertFalse(ate(NO_ABILITY, 2), berry)
            assertTrue(ate(NO_ABILITY, 4), berry)
        }
        val healthy = duel(able("gluttony", SNORLAX, "splash").holding("figy-berry")).withPlayer { it.copy(hp = it.stats.hp / 2 + 1) }
        assertEquals(emptyList(), healthy.play("splash").used)
    }

    /** One that has eaten its Sitrus Berry in the turn before, with all its HP again */
    private fun fed(ability: String, foe: NewPokemon = plain(GEODUDE, "splash")): BattleState =
        duel(able(ability, SNORLAX, "splash").holding("sitrus-berry"), foe).withPlayer { it.copy(hp = it.stats.hp / 2) }
            .play("splash", random = Unlucky()).state.withPlayer { it.copy(hp = it.stats.hp) }

    @Test
    fun `Harvest gives back the berry half of the times, and always in the sun`() {
        val state = fed("harvest")
        assertEquals("sitrus-berry", state.player.current.usedItem?.item)
        assertNull(state.play("splash", random = Always(50)).mine.heldItem)
        val back = state.play("splash", random = Always(49))
        assertEquals("sitrus-berry", back.mine.heldItem)
        assertEquals(
            listOf(Ability(me, SNORLAX, "harvest"), ItemMoved(me, SNORLAX, "sitrus-berry", ItemFate.HARVESTED)),
            back.events.takeLast(2),
        )
        val sunny = state.copy(weather = WeatherState(Weather.SUN, 3)).play("splash")
        assertEquals("sitrus-berry", sunny.mine.heldItem)
        assertEquals(emptyMap(), sunny.state.berriesEaten())
        assertEquals(mapOf(0 to "sitrus-berry"), state.berriesEaten())
        // Eaten again, it is lost again
        val again = sunny.state.withPlayer { it.copy(hp = 100) }.copy(weather = null).play("splash")
        assertEquals(mapOf(0 to "sitrus-berry"), again.state.berriesEaten())
        // Not an item that is not a berry, nor with something in its hands
        val herb = duel(able("harvest", SNORLAX, "splash")).withPlayer { it.copy(usedItem = UsedItem("white-herb", ItemOwner(me, 0), 1)) }
        assertNull(herb.play("splash", random = Always(0)).mine.heldItem)
        val busy = state.withPlayer { it.copy(heldItem = "leftovers") }
        assertEquals("leftovers", busy.play("splash", random = Always(0)).mine.heldItem)
    }

    @Test
    fun `Pickup takes what the other one has used in that turn`() {
        val state = duel(able("pickup", SNORLAX, "splash"), plain(MEW, "splash").holding("oran-berry"))
        val taken = state.withRival { it.copy(hp = 50) }.play("splash")
        assertEquals("oran-berry" to null, taken.mine.heldItem to taken.theirs.usedItem)
        assertEquals(ItemOwner(foe, 0), taken.mine.itemOwner)
        assertEquals(ItemFate.PICKED_UP, taken.all<ItemMoved>().single().fate)
        // Neither what was used before nor its own
        val late = duel(plain(SNORLAX, "splash"), plain(MEW, "splash").holding("oran-berry")).withRival { it.copy(hp = 50) }.play("splash").state
        assertNull(late.withPlayer { it.copy(pokemon = it.pokemon.copy(ability = "pickup")) }.play("splash").mine.heldItem)
        assertNull(fed("pickup").player.current.heldItem)
        // The berry of the player that the rival picks up is still lost
        val lost = fed(NO_ABILITY, able("pickup", MEW, "splash"))
        assertEquals("sitrus-berry", lost.rival.current.heldItem)
        assertEquals(mapOf(0 to "sitrus-berry"), lost.berriesEaten())
    }

    @Test
    fun `nobody eats by itself in front of Unnerve until it leaves`() {
        val hungry = plain(SNORLAX, "splash").holding("sitrus-berry")
        val state = teams(listOf(hungry), listOf(able("unnerve", MEW, "splash", "teleport"), plain(GEODUDE, "splash")))
            .withPlayer { it.copy(hp = 100) }
        val start = BattleEngine.start(listOf(hungry), listOf(able("unnerve", MEW, "splash")), TRAINER, Unlucky())
        assertTrue(Ability(foe, MEW, "unnerve") in start.events)
        assertEquals(listOf(MessageKey.UNNERVES), start.told(foe))

        assertEquals("sitrus-berry", state.play("splash").mine.heldItem)
        assertNull(state.play("splash", "teleport").mine.heldItem)
        // An item that is not a berry is not eaten
        val juice = duel(plain(SNORLAX, "splash").holding("berry-juice"), able("unnerve", MEW, "splash")).withPlayer { it.copy(hp = 100) }
        assertNull(juice.play("splash").mine.heldItem)
        val softened = duel(plain(GEODUDE, "splash").holding("passho-berry"), able("unnerve", MEW, "surf")).play("splash", "surf")
        assertEquals(emptyList(), softened.used)
    }

    @Test
    fun `Frisk reveals what is in front, and says nothing if there is nothing`() {
        fun met(item: String?) = BattleEngine.start(listOf(able("frisk", SNORLAX, "splash")), listOf(plain(MEW, "splash").holding(item)), TRAINER, Unlucky())
        val seen = met("leftovers")
        assertEquals(listOf(Ability(me, SNORLAX, "frisk"), ItemMoved(foe, MEW, "leftovers", ItemFate.REVEALED)), seen.events)
        assertEquals("leftovers", seen.state.rival.toResponse(seen.state, foe).members.single().heldItem)
        assertEquals("leftovers", seen.theirs.heldItem)
        assertEquals(emptyList(), met(null).events)
        assertTrue(met(null).theirs.itemSeen)
    }

    @Test
    fun `Unburden doubles the Speed of who has lost its item, while it has none`() {
        fun able(item: String?) = able("unburden", SNORLAX, "splash", "recycle", "fling", "tackle").holding(item)
        val base = duel(able(null)).player.current
        assertEquals(base.stats.speed, base.speed())
        val fast = duel(able("sitrus-berry")).withPlayer { it.copy(hp = 100) }.play("splash")
        assertEquals(2 * base.stats.speed, fast.mine.speed())
        assertEquals(base.stats.speed, fast.state.play("recycle").mine.run { if (heldItem == null) stats.speed else speed() })
        assertEquals(2 * base.stats.speed, duel(able("iron-ball")).play("fling").mine.speed())
        val robbed = duel(able("leftovers"), plain(MEW, "knock-off")).play("splash", "knock-off")
        assertEquals(2 * base.stats.speed, robbed.mine.speed())
        assertEquals(base.stats.speed, robbed.mine.recalled().speed())
    }

    @Test
    fun `Light Metal halves the weight, unless a Mold Breaker does not mind it`() {
        fun dealt(ability: String, breaker: String = NO_ABILITY, item: String? = null) =
            duel(able(breaker, charizard, "low-kick"), able(ability, SNORLAX, "splash").holding(item)).play("low-kick", random = Random(1))
                .all<Damage>().first { it.side == foe }.amount
        // Snorlax goes from 460 kg to 230, which is as bad, and to 115 with a Float Stone
        assertEquals(dealt(NO_ABILITY), dealt("light-metal"))
        assertTrue(dealt("light-metal", item = "float-stone") < dealt("light-metal"))
        assertEquals(dealt(NO_ABILITY, item = "float-stone"), dealt("light-metal", "mold-breaker", "float-stone"))
    }
}
