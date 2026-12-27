package dev.pokegame.friends

import dev.pokegame.support.TestClock
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.bool
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.utils.io.ByteReadChannel
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.time.Duration.Companion.seconds

class FriendRoutesTest {
    private val clock = TestClock()

    @Test
    fun `every friend route needs a session`() = withApi(clock) {
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/friends").status)
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/friends/inbox").status)
        assertEquals(HttpStatusCode.Unauthorized, client.get("/api/friends/1/card").status)
        assertEquals(HttpStatusCode.Unauthorized, client.delete("/api/friends/1").status)
        assertEquals(HttpStatusCode.Unauthorized, activity(null, "null").status)
        assertEquals(HttpStatusCode.Unauthorized, postJson("/api/friends/requests", """{"username":"ash"}""").status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/friends/requests/1/accept").status)
        assertEquals(HttpStatusCode.Unauthorized, client.post("/api/friends/requests/1/reject").status)
    }

    @Test
    fun `a request waits in the inbox and accepting it makes two friends`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("Brock")
        exec(dataSource, "UPDATE users SET trainer_sprite = 'red' WHERE id = 1")
        exec(dataSource, "INSERT INTO reputation (user_id, level) VALUES (1, 7)")

        // The name in any case, with spaces around
        val sent = add(ash, " bROCK ")
        assertEquals(HttpStatusCode.Created, sent.status)
        assertEquals("""{"requested":"Brock","friend":null}""", sent.bodyAsText())

        val inbox = inbox(brock)
        assertEquals(1, inbox.int("count"))
        val request = inbox.getValue("friendRequests").jsonArray.single().jsonObject
        assertEquals(clock.instant().toString(), request.string("createdAt"))
        val from = request.getValue("from").jsonObject
        assertEquals(1, from.long("id"))
        assertEquals("ash", from.string("username"))
        assertEquals("red", from.string("trainerSprite"))
        assertEquals(7, from.int("level"))
        assertEquals(0, inbox(ash).int("count"))
        assertEquals(emptyList(), friends(brock))

        val accepted = post(brock, "/api/friends/requests/${request.long("id")}/accept")
        assertEquals(HttpStatusCode.OK, accepted.status)
        assertEquals("ash", accepted.jsonObject().string("username"))

        assertEquals(0, inbox(brock).int("count"))
        assertEquals(listOf("ash"), friends(brock).map { it.string("username") })
        val mine = friends(ash).single()
        assertEquals(
            setOf("id", "username", "trainerSprite", "online", "level", "groupId", "activity", "lastSeen"),
            mine.keys,
        )
        assertEquals(JsonNull, mine["activity"])
        assertEquals(JsonNull, mine["lastSeen"])
        assertEquals(JsonNull, mine["groupId"])
        assertEquals("Brock", mine.string("username"))
        assertEquals(JsonNull, mine["trainerSprite"])
        assertEquals(false, mine.bool("online"))
        assertEquals(1, mine.int("level"))
        // Answered already
        assertEquals(HttpStatusCode.NotFound, post(brock, "/api/friends/requests/${request.long("id")}/accept").status)
    }

    @Test
    fun `friends come by name, whatever the case`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        for (name in listOf("misty", "Brock", "Zoe", "cynthia")) befriend(ash, registerAndGetToken(name), name)

        assertEquals(listOf("Brock", "cynthia", "misty", "Zoe"), friends(ash).map { it.string("username") })
        val answer = client.get("/api/friends") { bearerAuth(ash) }.jsonObject()
        assertEquals(50, answer.int("limit"))
    }

    @Test
    fun `nobody by that name, oneself or a body that is not one`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        val nobody = add(ash, "gary")
        assertEquals(HttpStatusCode.NotFound, nobody.status)
        val oneself = add(ash, "ASH")
        assertEquals(HttpStatusCode.NotFound, oneself.status)
        assertEquals(nobody.bodyAsText(), oneself.bodyAsText())
        assertEquals(HttpStatusCode.NotFound, add(ash, "").status)
        assertEquals(HttpStatusCode.BadRequest, postJson("/api/friends/requests", "{}", ash).status)
    }

    @Test
    fun `asking twice leaves one request`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")

        assertEquals(HttpStatusCode.Created, add(ash, "brock").status)
        assertEquals(HttpStatusCode.Created, add(ash, "brock").status)

        assertEquals(1, inbox(brock).int("count"))
    }

    @Test
    fun `adding who had asked first makes them friends`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        add(ash, "brock")

        val answer = add(brock, "Ash")

        assertEquals(HttpStatusCode.Created, answer.status)
        val body = answer.jsonObject()
        assertEquals(JsonNull, body["requested"])
        assertEquals("ash", body.getValue("friend").jsonObject.string("username"))
        assertEquals(0, inbox(brock).int("count"))
        assertEquals(listOf("brock"), friends(ash).map { it.string("username") })
        val again = add(ash, "brock")
        assertEquals(HttpStatusCode.Conflict, again.status)
        assertEquals("ALREADY_FRIENDS", again.jsonObject().string("code"))
    }

    @Test
    fun `two that add each other at once end up as friends, never with an error`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")

        val answers = coroutineScope {
            listOf(async { add(ash, "brock") }, async { add(brock, "ash") }).awaitAll()
        }

        assertEquals(listOf(HttpStatusCode.Created, HttpStatusCode.Created), answers.map { it.status })
        assertEquals(1, friends(ash).size)
        assertEquals(1, friends(brock).size)
        assertEquals(0, inbox(ash).int("count") + inbox(brock).int("count"))
    }

    @Test
    fun `only who received a request answers it, and rejecting drops it`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val misty = registerAndGetToken("misty")
        add(ash, "brock")
        val id = requestId(brock)

        for (stranger in listOf(ash, misty)) {
            assertEquals(HttpStatusCode.NotFound, post(stranger, "/api/friends/requests/$id/accept").status)
            assertEquals(HttpStatusCode.NotFound, post(stranger, "/api/friends/requests/$id/reject").status)
        }
        assertEquals(HttpStatusCode.NotFound, post(brock, "/api/friends/requests/nope/accept").status)
        assertEquals(HttpStatusCode.NotFound, post(brock, "/api/friends/requests/nope/reject").status)

        assertEquals(HttpStatusCode.NoContent, post(brock, "/api/friends/requests/$id/reject").status)
        assertEquals(HttpStatusCode.NotFound, post(brock, "/api/friends/requests/$id/reject").status)
        assertEquals(0, inbox(brock).int("count"))
        assertEquals(emptyList(), friends(ash))
        // They can ask again
        assertEquals(HttpStatusCode.Created, add(ash, "brock").status)
        assertEquals(1, inbox(brock).int("count"))
    }

    @Test
    fun `nobody passes fifty friends, whoever of the two is full`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        val misty = registerAndGetToken("misty")
        add(brock, "ash")
        add(ash, "misty")
        fill(dataSource, userId = 1)

        // Ash is full: cannot send, accept, nor add who had asked
        val send = add(ash, "misty")
        assertEquals(HttpStatusCode.Conflict, send.status)
        assertEquals("FRIEND_LIMIT", send.jsonObject().string("code"))
        assertEquals("FRIEND_LIMIT", add(ash, "brock").jsonObject().string("code"))
        val accept = post(ash, "/api/friends/requests/${requestId(ash)}/accept")
        assertEquals(HttpStatusCode.Conflict, accept.status)
        assertEquals("FRIEND_LIMIT", accept.jsonObject().string("code"))

        // And the others cannot accept Ash either; the request goes on waiting
        val other = post(misty, "/api/friends/requests/${requestId(misty)}/accept")
        assertEquals(HttpStatusCode.Conflict, other.status)
        assertEquals("OTHER_FRIEND_LIMIT", other.jsonObject().string("code"))
        assertEquals(1, inbox(misty).int("count"))
        assertEquals(50, friends(ash).size)

        // With one friend less there is room
        assertEquals(HttpStatusCode.NoContent, delete(ash, friends(ash).first().long("id")).status)
        assertEquals(HttpStatusCode.OK, post(misty, "/api/friends/requests/${requestId(misty)}/accept").status)
        assertEquals(50, friends(ash).size)
    }

    @Test
    fun `accepting two requests at once with room for one lets only one in`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        for (name in listOf("brock", "misty")) add(registerAndGetToken(name), "ash")
        fill(dataSource, userId = 1, friends = 49)
        val ids = inbox(ash).getValue("friendRequests").jsonArray.map { it.jsonObject.long("id") }

        val answers = coroutineScope {
            ids.map { async { post(ash, "/api/friends/requests/$it/accept").status } }.awaitAll()
        }

        assertEquals(setOf(HttpStatusCode.OK, HttpStatusCode.Conflict), answers.toSet())
        assertEquals(50, friends(ash).size)
    }

    @Test
    fun `removing a friend ends it for both`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")

        assertEquals(HttpStatusCode.NoContent, delete(ash, 2).status)

        assertEquals(emptyList(), friends(ash))
        assertEquals(emptyList(), friends(brock))
        assertEquals(HttpStatusCode.NotFound, delete(ash, 2).status)
        assertEquals(HttpStatusCode.NotFound, client.delete("/api/friends/nope") { bearerAuth(ash) }.status)
    }

    @Test
    fun `the card of a friend has what it shows and nothing private`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        assertEquals(HttpStatusCode.NotFound, card(ash, 2).status)
        befriend(ash, brock, "brock")
        exec(dataSource, "UPDATE users SET trainer_sprite = 'brock', card_style = 'journal', language = 'es' WHERE id = 2")
        exec(dataSource, "INSERT INTO reputation (user_id, level, points) VALUES (2, 3, 47)")
        exec(dataSource, "INSERT INTO wallets (user_id, pokedollars) VALUES (2, 1234) ON CONFLICT (user_id) DO UPDATE SET pokedollars = 1234")
        exec(dataSource, "DELETE FROM pokemon_copies WHERE user_id = 2")
        // Eight species, one a day, and the first of them again at the end
        (listOf(1, 2, 3, 4, 5, 6, 7, 8, 1)).forEachIndexed { day, species -> giveCopy(dataSource, 2, species, day) }
        // Two leaders of the first medal give it once, and those of the one who asks do not count
        exec(
            dataSource,
            "INSERT INTO gym_wins (user_id, difficulty, leader, won_at) VALUES (2, 'normal', 'misty', now()), " +
                "(2, 'normal', 'brock', now()), (2, 'normal', 'roark', now()), (2, 'hard', 'brock', now()), (1, 'normal', 'whitney', now())",
        )

        val answer = card(ash, 2)

        assertEquals(HttpStatusCode.OK, answer.status)
        val card = answer.jsonObject()
        assertEquals(
            setOf("id", "username", "createdAt", "trainerSprite", "cardStyle", "caught", "team", "medals", "reputation", "hardMedals"),
            card.keys,
        )
        assertEquals("brock", card.string("username"))
        assertEquals("brock", card.string("trainerSprite"))
        assertEquals("journal", card.string("cardStyle"))
        assertFalse("1234" in answer.bodyAsText())
        assertEquals(8, card.int("caught"))
        assertEquals(listOf("1", "8", "7", "6", "5", "4"), card.getValue("team").jsonArray.map { it.jsonPrimitive.content })
        assertEquals("[1,2]", card.getValue("medals").toString())
        assertEquals("[1]", card.getValue("hardMedals").toString())
        val reputation = card.getValue("reputation").jsonObject
        assertEquals(3, reputation.int("level"))
        assertEquals(47, reputation.int("points"))
        assertEquals(120, reputation.int("next"))

        for (day in listOf("09", "10")) {
            exec(
                dataSource,
                "INSERT INTO hall_of_fame (user_id, difficulty, rivals, team, entered_at) VALUES (2, 'normal', '', '[]', '2026-12-${day}T10:00:00Z')",
            )
        }
        exec(
            dataSource,
            "INSERT INTO hall_of_fame (user_id, difficulty, rivals, team, entered_at) VALUES (2, 'hard', '', '[]', '2026-12-12T10:00:00Z')",
        )
        val champion = card(ash, 2).jsonObject()
        assertEquals("""{"firstAt":"2026-12-09T10:00:00Z","times":2}""", champion["hallOfFame"].toString())
        assertEquals("""{"firstAt":"2026-12-12T10:00:00Z","times":1}""", champion["hardHallOfFame"].toString())

        assertEquals(HttpStatusCode.NotFound, card(ash, 1).status)
        assertEquals(HttpStatusCode.NotFound, client.get("/api/friends/nope/card") { bearerAuth(ash) }.status)
    }

    @Test
    fun `the stream tells about requests, friendships and friends that come online`() = withApi(clock) {
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")

        client.prepareGet("/api/notices/stream") { bearerAuth(ash) }.execute { response ->
            val body = response.bodyAsChannel()
            withTimeout(20.seconds) {
                assertEquals(listOf(": ping", ""), body.lines(2))

                add(brock, "ash")
                assertEquals(friendsEvent, body.lines(3))
                // Brock has no browser open yet
                assertEquals(false, inbox(ash).getValue("friendRequests").jsonArray.single().jsonObject
                    .getValue("from").jsonObject.bool("online"))

                // The other side accepts: it had asked first
                add(ash, "brock")
                assertEquals(friendsEvent, body.lines(3))
                assertEquals(true, friends(brock).single().bool("online"))
                assertEquals(false, friends(ash).single().bool("online"))

                client.prepareGet("/api/notices/stream") { bearerAuth(brock) }.execute { other ->
                    assertEquals(listOf(": ping", ""), other.bodyAsChannel().lines(2))
                    assertEquals(friendsEvent, body.lines(3))
                    assertEquals(true, friends(ash).single().bool("online"))
                }

                delete(brock, 1)
                assertEquals(friendsEvent, body.lines(3))
                assertEquals(HttpStatusCode.NoContent, post(ash, "/api/auth/logout").status)
            }
        }
    }

    @Test
    fun `friends see what someone does as it changes, and nobody else does`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")
        exec(dataSource, "UPDATE users SET last_seen_at = '2026-12-20T10:00:00Z'")

        client.prepareGet("/api/notices/stream") { bearerAuth(ash) }.execute { response ->
            val body = response.bodyAsChannel()
            withTimeout(20.seconds) {
                assertEquals(listOf(": ping", ""), body.lines(2))
                client.prepareGet("/api/notices/stream") {
                    bearerAuth(brock)
                    header("X-Tab", "one")
                }.execute { other ->
                    assertEquals(listOf(": ping", ""), other.bodyAsChannel().lines(2))
                    assertEquals(friendsEvent, body.lines(3))
                    // Online, so when they were last seen is not told
                    assertEquals(JsonNull, friends(ash).single()["lastSeen"])
                    for (doing in listOf("battle", "circle", "memory", "reflex", "story")) {
                        val answer = activity(brock, "\"$doing\"")
                        assertEquals(HttpStatusCode.NoContent, answer.status)
                        assertEquals(friendsEvent, body.lines(3))
                        assertEquals(doing, friends(ash).single().string("activity"))
                    }
                    assertEquals(HttpStatusCode.NoContent, activity(brock, "null").status)
                    assertEquals(friendsEvent, body.lines(3))
                    assertEquals(JsonNull, friends(ash).single()["activity"])
                }
                assertEquals(HttpStatusCode.NoContent, post(ash, "/api/auth/logout").status)
            }
        }
    }

    @Test
    fun `an activity that does not exist is rejected`() = withApi(clock) {
        val ash = registerAndGetToken("ash")

        val answer = activity(ash, "\"shop\"")
        assertEquals(HttpStatusCode.BadRequest, answer.status)
        assertEquals(
            """{"error":"activity must be null or one of battle, circle, memory, reflex, story"}""",
            answer.bodyAsText(),
        )
        assertEquals(HttpStatusCode.BadRequest, activity(ash, "7").status)
    }

    @Test
    fun `the last connection of a friend is only told when they show it`() = withApi(clock) { dataSource ->
        val ash = registerAndGetToken("ash")
        val brock = registerAndGetToken("brock")
        befriend(ash, brock, "brock")
        exec(dataSource, "UPDATE users SET last_seen_at = '2026-12-20T10:00:00Z' WHERE id = 2")

        assertEquals("2026-12-20T10:00:00Z", friends(ash).single().string("lastSeen"))
        // Never connected since it is saved
        assertEquals(JsonNull, friends(brock).single()["lastSeen"])

        exec(dataSource, "UPDATE users SET show_last_seen = FALSE WHERE id = 2")
        exec(dataSource, "UPDATE users SET last_seen_at = '2026-12-21T10:00:00Z' WHERE id = 1")
        val answer = client.get("/api/friends") { bearerAuth(ash) }.bodyAsText()
        assertFalse("2026-12-20" in answer, answer)
        // Hiding one's own does not hide those of the others
        assertEquals("2026-12-21T10:00:00Z", friends(brock).single().string("lastSeen"))
    }

    private suspend fun ApplicationTestBuilder.activity(token: String?, activity: String) =
        client.put("/api/friends/activity") {
            token?.let { bearerAuth(it) }
            header("X-Tab", "one")
            contentType(ContentType.Application.Json)
            setBody("""{"activity":$activity}""")
        }

    private val friendsEvent = listOf("event: friends", "data: {}", "")

    private suspend fun ByteReadChannel.lines(count: Int) = List(count) { readUTF8Line() }

    private suspend fun ApplicationTestBuilder.add(token: String, username: String) =
        postJson("/api/friends/requests", """{"username":"$username"}""", token)

    /** [from] asks [username], whose session is [to], and they accept. */
    private suspend fun ApplicationTestBuilder.befriend(from: String, to: String, username: String) {
        add(from, username)
        assertEquals(HttpStatusCode.OK, post(to, "/api/friends/requests/${requestId(to)}/accept").status)
    }

    private suspend fun ApplicationTestBuilder.post(token: String, path: String): HttpResponse =
        client.post(path) { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.delete(token: String, friendId: Long): HttpResponse =
        client.delete("/api/friends/$friendId") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.card(token: String, friendId: Long): HttpResponse =
        client.get("/api/friends/$friendId/card") { bearerAuth(token) }

    private suspend fun ApplicationTestBuilder.friends(token: String): List<JsonObject> =
        client.get("/api/friends") { bearerAuth(token) }.jsonObject().getValue("friends").jsonArray.map { it.jsonObject }

    private suspend fun ApplicationTestBuilder.inbox(token: String): JsonObject =
        client.get("/api/friends/inbox") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.requestId(token: String): Long =
        inbox(token).getValue("friendRequests").jsonArray.first().jsonObject.long("id")

    /** Gives [userId] as many [friends], made up for it. */
    private fun fill(dataSource: DataSource, userId: Long, friends: Int = 50) {
        exec(
            dataSource,
            """
            WITH people AS (
                INSERT INTO users (username, email_hash, password_hash)
                SELECT 'extra_' || n, 'hash_' || n, 'x' FROM generate_series(1, $friends) n RETURNING id
            )
            INSERT INTO friendships (user_id, friend_id, created_at)
            SELECT $userId, id, now() FROM people UNION ALL SELECT id, $userId, now() FROM people
            """,
        )
    }

    private fun giveCopy(dataSource: DataSource, userId: Long, species: Int, day: Int) = exec(
        dataSource,
        """
        INSERT INTO pokemon_copies (user_id, pokemon_id, captured_at, box_number, box_slot, level, nature, ability, moves)
        VALUES ($userId, $species, TIMESTAMPTZ '2026-12-01' + INTERVAL '$day days', 1, $day, 5, 'hardy', 'overgrow', 'tackle')
        """,
    )

    private fun exec(dataSource: DataSource, sql: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }
}
