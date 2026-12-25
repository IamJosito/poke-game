package dev.pokegame.friends

import dev.pokegame.support.bool
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.string
import io.ktor.websocket.CloseReason
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds

private const val RATTATA = 19
private const val SNORLAX = 143
private const val MAGIKARP = 129

/** The items in the battles between friends: what each one is told of them, and that nobody loses nor wins any. */
class FriendBattleItemsTest {
    @Test
    fun `whoever wins, a berry eaten and an item stolen are still of who brought them`() {
        // Whether the one with the berry is the one who wins, and then the one who loses
        for ((thief, eater) in listOf(5 to 60, 60 to 5)) {
            battles {
                armed(thief, eater)
                val before = things()
                val (one, two) = arrive(openBattle())
                one.say(actionText(1, move("thief")))
                two.say(actionText(1, move("bite")))
                val (stolen, seen) = one.until("battle") to two.until("battle")
                if (thief > eater) {
                    // The berry goes with the first bite, which is stealing it
                    assertEquals("STOLEN", stolen.items().single { it.string("type") == "itemMoved" }.string("fate"))
                }
                val ends = fightOut(one to stolen, two to seen)

                assertEquals(if (thief > eater) "WON" else "LOST", ends[0].view.string("outcome"))
                assertEquals(before, things())
                assertEquals(1L, count("SELECT count(*) FROM friend_battles"))
            }
        }
    }

    @Test
    fun `giving up, not coming back or being out of time takes nothing either`() =
        battles(LiveTimes(back = SHORT_BACK, turn = 300.milliseconds)) {
            // It would go on for long
            armed(5, 60)
            sql("UPDATE pokemon_copies SET held_item = 'leppa-berry', moves = 'splash' WHERE user_id = 2")
            sql("UPDATE pokemon_copies SET moves = 'covet' WHERE user_id = 1")
            val before = things()

            val (one, two) = arrive(openBattle())
            // Nobody chooses, so Ash steals the berry
            val turn = one.until("battle") { it.items().any { item -> item.string("type") == "itemMoved" } }
            assertEquals("leppa-berry", turn.held("player"))
            two.say("""{"type":"forfeit"}""")
            one.until("battle") { it.view.string("phase") == "ENDED" }
            assertEquals(before, things())

            val (again, gone) = arrive(openBattle())
            again.until("battle") { it.held("player") == "leppa-berry" }
            again.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
            gone.until("battle") { it.view.string("phase") == "ENDED" }
            assertEquals(before, things())
            assertEquals(2L, count("SELECT count(*) FROM friend_battles WHERE forfeit"))
        }

    @Test
    fun `each one sees only what they hold, also in the challenge and on coming back, until it goes off`() = battles {
        sql("UPDATE pokemon_copies SET held_item = 'charcoal' WHERE user_id = 1")
        sql("UPDATE pokemon_copies SET held_item = 'leftovers', moves = 'splash' WHERE user_id = 2")
        val id = challenge(ash, 2).jsonObject().string("id")
        assertFalse("charcoal" in inbox(brock).toString())
        val room = answerChallenge(brock, id, "accept").jsonObject().string("room")
        val (one, two) = enter(ash, room) to enter(brock, room)
        val starts = listOf(one, two).map { it.until("battle") }
        assertEquals(listOf("charcoal" to null, "leftovers" to null), starts.map { it.held("player") to it.held("rival") })
        assertFalse("leftovers" in starts[0].toString())
        assertFalse("charcoal" in starts[1].toString())
        assertFalse("leftovers" in enter(ash, room, "tab-$ash".take(20)).until("battle").toString())

        val back = enter(ash, room, "tab-$ash".take(20))
        back.until("battle")
        back.say(actionText(1, move("tackle")))
        two.say(actionText(1, move("splash")))
        // Haunter's Tackle hurts Pikachu, who then recovers with its Leftovers
        val turn = back.until("battle") { it.int("version") == 2 }
        val item = turn.items().single()
        assertEquals(listOf("RIVAL", "leftovers", "false"), listOf("side", "item", "spent").map(item::string))
        assertEquals("PLAYER", two.until("battle").items().single().string("side"))
        // From then on they know it, also after a reload
        val reloaded = enter(ash, room, "tab-$ash".take(20)).until("battle")
        assertEquals(JsonNull, reloaded["events"])
        assertEquals("leftovers", reloaded.held("rival"))
    }

    @Test
    fun `an even battle is fought with the items of the saved teams, which nobody has`() = battles {
        fun team(first: Int, ability: String, item: String?) = listOf(
            Triple(first, ability, item),
            Triple(25, "static", "focus-sash"),
            Triple(7, "torrent", null),
        ).joinToString(",", """{"pokemon":[""", "]}") { (species, own, held) ->
            """{"pokemonId":$species,"nature":"hardy","ability":"$own","points":[0,0,0,0,0,0],""" +
                """"moves":["${if (species == 25) "thunder-shock" else "tackle"}",null,null,null],"heldItem":${held?.let { "\"$it\"" }}}"""
        }
        suspend fun save(token: String, body: String) =
            api.postJson("/api/friends/teams", body, token).jsonObject().long("id")
        val mine = save(ash, team(RATTATA, "run-away", "life-orb"))
        val theirs = save(brock, team(SNORLAX, "immunity", "sitrus-berry"))
        val before = things()
        val id = challenge(ash, 2, """{"mode":"even","teamId":$mine}""").jsonObject().string("id")
        val room = answerChallenge(brock, id, "accept", """{"teamId":$theirs}""").jsonObject().string("room")
        val (one, two) = enter(ash, room) to enter(brock, room)
        val (start, seen) = one.until("battle") to two.until("battle")
        assertEquals("life-orb" to null, start.held("player") to start.held("rival"))
        assertEquals("sitrus-berry" to null, seen.held("player") to seen.held("rival"))

        one.say(actionText(1, move("tackle")))
        two.say(actionText(1, move("tackle")))
        val turn = one.until("battle")
        assertTrue(turn.items().any { it.string("item") == "life-orb" && it.string("side") == "PLAYER" })
        val ends = fightOut(one to turn, two to two.until("battle"))

        assertEquals(setOf("WON", "LOST"), ends.map { it.view.string("outcome") }.toSet())
        assertEquals(before, things())
        assertFalse("life-orb" in before.substringBefore("teams"))
    }

    @Test
    fun `when nobody chooses who comes out after an Eject Button, anybody does`() =
        battles(LiveTimes(turn = 700.milliseconds)) {
            sql("DELETE FROM pokemon_copies")
            sql(copyInTeam(1, MAGIKARP, "swift-swim", "splash"))
            sql(copyInTeam(1, SNORLAX, "immunity", "splash").replace("$SNORLAX, 0,", "$SNORLAX, 1,"))
            sql(copyInTeam(2, SNORLAX, "immunity", "tackle"))
            sql("UPDATE pokemon_copies SET held_item = 'eject-button' WHERE pokemon_id = $MAGIKARP")
            val (one, two) = arrive(openBattle())
            two.say(actionText(1, move("tackle")))

            val pressed = one.until("battle") { it.view.string("phase") == "REPLACING" }
            val waiting = two.until("battle") { it.view.string("phase") == "REPLACING" }
            assertEquals(true to false, pressed.view.bool("choosing") to waiting.view.bool("choosing"))
            assertEquals("TOO_LATE", two.act(waiting.int("version"), move("tackle")))

            val out = two.until("battle") { it.int("version") == waiting.int("version") + 1 }
            assertEquals(1, out.side("rival").int("active"))
            assertEquals("CHOOSING", out.view.string("phase"))
        }

    /** Ash has a Rattata that steals and Brock a Snorlax with a berry and an object more in his bag. */
    private fun Live.armed(thief: Int, eater: Int) {
        sql("DELETE FROM pokemon_copies")
        sql(copyInTeam(1, RATTATA, "run-away", "thief") + ";" + copyInTeam(2, SNORLAX, "immunity", "bite"))
        sql("UPDATE pokemon_copies SET level = $thief WHERE user_id = 1")
        sql("UPDATE pokemon_copies SET level = $eater, held_item = 'sitrus-berry' WHERE user_id = 2")
        sql("INSERT INTO held_items (user_id, item_id) VALUES (1, 'charcoal'), (2, 'leftovers')")
    }

    /** What each one has to hold: the bag, what the copies hold and what the saved teams do. */
    private fun Live.things(): String = transaction(database()) {
        listOf(
            "SELECT 'objects', user_id, item_id FROM held_items ORDER BY 2, 3",
            "SELECT 'bag', user_id::text, i::text FROM inventory_items i ORDER BY 2, 3",
            "SELECT 'copies', id, held_item FROM pokemon_copies ORDER BY 2",
            "SELECT 'teams', team_id::text || '-' || position, held_item FROM friend_team_pokemon ORDER BY 2",
        ).flatMap { query ->
            exec(query) { rows ->
                buildList { while (rows.next()) add((1..3).joinToString { rows.getString(it) ?: "-" }) }
            }.orEmpty()
        }.joinToString("\n")
    }

    private fun JsonObject.items() = events().filter { it.string("type") in listOf("item", "itemMoved") }

    /** The item of the one out for that side, if it is told. */
    private fun JsonObject.held(side: String): String? = side(side).run {
        (getValue("members").jsonArray[int("active")].jsonObject["heldItem"] as? JsonPrimitive)?.content
    }
}
