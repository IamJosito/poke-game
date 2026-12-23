package dev.pokegame.friends

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.notices.NoticeHub
import dev.pokegame.support.copies
import dev.pokegame.support.int
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.startMigratedPostgres
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocketSession
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.utils.io.readLine
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import io.ktor.websocket.send
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

private const val ORIGIN = "http://localhost:4200"

/** Ash is user 1, with a Haunter, and Brock is user 2, with a Pikachu. They are friends and online. */
class LiveTradesTest {
    @Test
    fun `every route needs a session`() = withApi {
        val answers = listOf(
            client.get("/api/friends/live-trades"),
            client.post("/api/friends/2/live-trades"),
            client.post("/api/friends/live-trades/x/accept"),
            client.post("/api/friends/live-trades/x/reject"),
        )
        assertEquals(List(4) { HttpStatusCode.Unauthorized }, answers.map { it.status })
    }

    @Test
    fun `inviting tells the friend, who can say no`() = live {
        val invited = invite(ash)
        assertEquals(HttpStatusCode.Created, invited.status)
        val id = invited.jsonObject().string("id")

        val invitation = situation(brock).getValue("invitation").jsonObject
        assertEquals(id, invitation.string("id"))
        assertEquals("ash", invitation.getValue("from").jsonObject.string("username"))
        assertEquals(60_000, invitation.long("totalMs"))
        assertTrue(invitation.long("remainingMs") in 50_000..60_000)
        assertEquals(JsonNull, situation(ash)["invitation"])

        // Only who received it answers it
        assertEquals(HttpStatusCode.NotFound, answer(ash, id, "accept").status)
        assertEquals(HttpStatusCode.NotFound, answer(ash, id, "reject").status)
        assertEquals(HttpStatusCode.NoContent, answer(brock, id, "reject").status)
        assertEquals(HttpStatusCode.NotFound, answer(brock, id, "accept").status)
        assertEquals(JsonNull, situation(brock)["invitation"])
        assertEquals(listOf("brock"), cancelledBy(ash))
        assertEquals(emptyList(), cancelledBy(brock))
    }

    @Test
    fun `only a friend who is online and free can be invited`() = live {
        val misty = registerAndGetToken("misty")
        assertEquals(HttpStatusCode.NotFound, invite(ash, 3).status)
        assertEquals(HttpStatusCode.NotFound, invite(ash, 1).status)
        assertEquals(HttpStatusCode.NotFound, invite(ash, "nobody").status)
        befriend(ash to "ash", misty to "misty")
        befriend(brock to "brock", misty to "misty")
        assertEquals("409 FRIEND_OFFLINE", invite(ash, 3).code())

        online(misty)
        assertEquals(HttpStatusCode.Created, invite(ash).status)
        assertEquals("409 BUSY", invite(ash, 3).code())
        assertEquals("409 BUSY", invite(brock, 1).code())
        assertEquals("409 FRIEND_BUSY", invite(misty, 1).code())
    }

    @Test
    fun `an invitation without an answer runs out`() = live(LiveTimes(invitation = 100.milliseconds)) {
        val id = invite(ash).jsonObject().string("id")
        eventually { assertEquals(listOf("brock"), cancelledBy(ash)) }
        assertEquals(JsonNull, situation(brock)["invitation"])
        assertEquals(HttpStatusCode.NotFound, answer(brock, id, "accept").status)
        // And they are free again
        assertEquals(HttpStatusCode.Created, invite(brock, 1).status)
    }

    @Test
    fun `a trade swaps the two copies and tells each one what they got`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        one.say("""{"type":"offer","copyId":$haunter}""")
        two.say("""{"type":"offer","copyId":$pikachu}""")

        val table = one.table { it.side("theirs").pokemon != null && it.side("mine").pokemon != null }
        assertEquals("brock", table.getValue("friend").jsonObject.string("username"))
        val theirs = checkNotNull(table.side("theirs").pokemon)
        assertEquals(25, theirs.int("pokemonId"))
        assertEquals("static", theirs.string("ability"))
        // Which copy it is only matters to its owner
        assertEquals(JsonNull, theirs["copyId"])
        assertEquals(haunter, checkNotNull(table.side("mine").pokemon).long("copyId"))
        assertEquals("true", checkNotNull(table.side("mine").pokemon).string("evolves"))

        val revision = table.int("revision")
        one.say("""{"type":"confirm","revision":$revision}""")
        assertTrue(two.table { it.side("theirs").confirmed }.side("mine").pokemon != null)
        assertTrue(situation(ash)["cancelled"] == JsonArray(emptyList()))
        two.say("""{"type":"confirm","revision":$revision}""")

        val gotAsh = one.until("traded")
        assertEquals(93, gotAsh.getValue("sent").jsonObject.int("pokemonId"))
        assertEquals(25, gotAsh.getValue("received").jsonObject.getValue("copy").jsonObject.int("pokemonId"))
        assertEquals(JsonNull, gotAsh.getValue("received").jsonObject["evolvedFrom"])
        val gotBrock = two.until("traded")
        assertEquals("ash", gotBrock.getValue("friend").jsonObject.string("username"))
        assertEquals(93, gotBrock.getValue("received").jsonObject.int("evolvedFrom"))
        assertEquals(94, gotBrock.getValue("received").jsonObject.getValue("copy").jsonObject.int("pokemonId"))

        assertEquals(listOf(pikachu to 25), box(ash))
        assertEquals(listOf(haunter to 94), box(brock))
        // Nothing to come back to for who saw it
        one.close(CloseReason(CloseReason.Codes.NORMAL, ""))
        eventually { assertEquals(JsonNull, situation(ash)["room"]) }
        assertEquals(room, situation(brock).string("room"))
        assertEquals(HttpStatusCode.Created, invite(ash).status)
    }

    @Test
    fun `changing the offer takes both confirmations away`() = live {
        val other = giveCopy(1, 7, 1)
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        val revision = offerBoth(one, two)
        two.say("""{"type":"confirm","revision":$revision}""")
        one.table { it.side("theirs").confirmed }

        one.say("""{"type":"offer","copyId":$other}""")
        val changed = two.table { it.int("revision") > revision }
        assertFalse(changed.side("mine").confirmed)
        assertEquals(7, checkNotNull(changed.side("theirs").pokemon).int("pokemonId"))

        // Confirming the offers of before is not confirming these ones
        two.say("""{"type":"confirm","revision":$revision}""")
        assertEquals("OFFER_CHANGED", two.until("error").string("code"))
        one.say("""{"type":"confirm","revision":${changed.int("revision")}}""")
        assertFalse(one.table { it.side("mine").confirmed }.side("theirs").confirmed)
        assertEquals(2, box(ash).size)
    }

    @Test
    fun `both confirming at once swaps them only once`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        val revision = offerBoth(one, two)
        coroutineScope {
            repeat(5) {
                launch { one.say("""{"type":"confirm","revision":$revision}""") }
                launch { two.say("""{"type":"confirm","revision":$revision}""") }
            }
        }
        one.until("traded")
        two.until("traded")
        delay(200)
        assertEquals(listOf(pikachu to 25), box(ash))
        assertEquals(listOf(haunter to 94), box(brock))
    }

    @Test
    fun `a copy that cannot be sent any more is not swapped`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        val revision = offerBoth(one, two)
        one.say("""{"type":"confirm","revision":$revision}""")
        two.table { it.side("theirs").confirmed }
        sql("UPDATE pokemon_copies SET protected = true WHERE id = $haunter")
        two.say("""{"type":"confirm","revision":$revision}""")

        assertEquals("COPY_NOT_AVAILABLE", one.until("error").string("code"))
        assertEquals("COPY_NOT_AVAILABLE", two.until("error").string("code"))
        val table = two.table { it.side("theirs").pokemon == null }
        assertFalse(table.side("mine").confirmed)
        assertNotNull(table.side("mine").pokemon)
        assertEquals(listOf(haunter to 93), box(ash))
        assertEquals(listOf(pikachu to 25), box(brock))

        // Nor offered, and without it there is nothing to confirm
        one.say("""{"type":"offer","copyId":$haunter}""")
        assertEquals("COPY_NOT_AVAILABLE", one.until("error").string("code"))
        one.say("""{"type":"offer","copyId":$pikachu}""")
        assertEquals("COPY_NOT_AVAILABLE", one.until("error").string("code"))
        two.say("""{"type":"confirm","revision":${table.int("revision")}}""")
        assertEquals("NOTHING_OFFERED", two.until("error").string("code"))
    }

    @Test
    fun `ending the friendship ends the trade`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        offerBoth(one, two)
        assertEquals(HttpStatusCode.NoContent, client.delete("/api/friends/2") { bearerAuth(ash) }.status)
        one.until("cancelled")
        two.until("cancelled")
        assertEquals(listOf("ash"), cancelledBy(brock))
        assertEquals(emptyList(), cancelledBy(ash))
        assertEquals(listOf(haunter to 93), box(ash))
    }

    @Test
    fun `the friendship is checked again when swapping`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        val revision = offerBoth(one, two)
        sql("DELETE FROM friendships")
        one.say("""{"type":"confirm","revision":$revision}""")
        two.say("""{"type":"confirm","revision":$revision}""")
        one.until("cancelled")
        two.until("cancelled")
        assertEquals(listOf(haunter to 93), box(ash))
        assertEquals(listOf(pikachu to 25), box(brock))
    }

    @Test
    fun `cancelling changes nothing and tells the other one`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        offerBoth(one, two)
        one.say("""{"type":"cancel"}""")
        two.until("cancelled")
        assertEquals(listOf("ash"), cancelledBy(brock))
        assertEquals(emptyList(), cancelledBy(ash))
        assertEquals(JsonNull, situation(ash)["room"])
        assertEquals(listOf(haunter to 93), box(ash))
    }

    @Test
    fun `who comes back in time finds the room as it was`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        val revision = offerBoth(one, two)
        two.say("""{"type":"confirm","revision":$revision}""")
        one.table { it.side("theirs").confirmed }
        two.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
        assertTrue(one.table { !it.side("theirs").connected }.side("theirs").confirmed)
        assertEquals(room, situation(brock).string("room"))

        // Nothing is swapped while one of them would not see it
        one.say("""{"type":"confirm","revision":$revision}""")
        one.table { it.side("mine").confirmed }
        assertEquals(listOf(haunter to 93), box(ash))

        enter(brock, room, client = "reloaded").until("traded")
        one.until("traded")
        assertEquals(listOf(pikachu to 25), box(ash))
    }

    @Test
    fun `who does not come back in time calls it off`() = live(LiveTimes(back = 300.milliseconds)) {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        offerBoth(one, two)
        two.close(CloseReason(CloseReason.Codes.GOING_AWAY, ""))
        one.until("cancelled")
        assertEquals(listOf("brock"), cancelledBy(ash))
        assertEquals("NO_ROOM", enter(brock, room).until("error").string("code"))
        assertEquals(listOf(haunter to 93), box(ash))
        assertEquals(listOf(pikachu to 25), box(brock))
    }

    @Test
    fun `who never arrives calls it off too`() = live(LiveTimes(back = 300.milliseconds)) {
        enter(ash, openRoom()).until("cancelled")
        assertEquals(listOf("brock"), cancelledBy(ash))
    }

    @Test
    fun `the same tab takes its place back, and another one does not`() = live {
        val room = openRoom()
        val first = enter(ash, room, client = "tab")
        first.until("trade")
        assertEquals("ALREADY_OPEN", enter(ash, room, client = "other").until("error").string("code"))

        val again = enter(ash, room, client = "tab")
        assertTrue(again.table { true }.side("mine").connected)
        first.ends()
        again.say("""{"type":"offer","copyId":$haunter}""")
        again.table { it.side("mine").pokemon != null }
    }

    @Test
    fun `the room of others does not exist`() = live {
        val misty = registerAndGetToken("misty")
        val room = openRoom()
        assertEquals("NO_ROOM", enter(misty, room).until("error").string("code"))
        assertEquals("NO_ROOM", enter(ash, "nope").until("error").string("code"))
        assertEquals(JsonNull, situation(misty)["room"])
    }

    @Test
    fun `only the pages allowed can connect`() = live {
        for (origin in listOf("https://evil.example", "http://localhost:4200.evil.example", null)) {
            assertFailsWith<Exception>("$origin") { connect(origin) }
        }
        // The same connection from the app does go through
        connect(ORIGIN).say("""{"type":"auth","token":"$ash"}""")
    }

    @Test
    fun `the first message has to be a valid session`() = live {
        val firsts = listOf(
            """{"type":"auth","token":"nope"}""",
            """{"type":"join","room":"x","client":"tab"}""",
            """{"type":"dance"}""",
            "hello",
        )
        for (first in firsts) {
            val connection = connect()
            connection.say(first)
            assertEquals(CloseReason.Codes.VIOLATED_POLICY, connection.ends()?.knownReason, first)
        }
        val named = connect()
        named.say("""{"type":"auth","token":"$ash"}""")
        named.say("""{"type":"join","room":"x","client":""}""")
        assertEquals(CloseReason.Codes.VIOLATED_POLICY, named.ends()?.knownReason)
    }

    @Test
    fun `who says nothing is not waited for`() = live(LiveTimes(authentication = 200.milliseconds)) {
        assertEquals(CloseReason.Codes.VIOLATED_POLICY, connect().ends()?.knownReason)
    }

    @Test
    fun `a message too long ends the connection, and one that makes no sense does not`() = live {
        val room = openRoom()
        val one = enter(ash, room)
        one.until("trade")
        one.say("nonsense")
        assertEquals("INVALID", one.until("error").string("code"))
        one.say("""{"type":"join","room":"$room","client":"tab"}""")
        assertEquals("INVALID", one.until("error").string("code"))
        one.say("""{"type":"offer","copyId":"${"9".repeat(2000)}"}""")
        one.ends()
        eventually { assertFalse(enter(brock, room).table { true }.side("theirs").connected) }
    }

    @Test
    fun `logging out closes the connection`() = live {
        val room = openRoom()
        val (one, two) = enter(ash, room) to enter(brock, room)
        two.table { it.side("theirs").connected }
        assertEquals(HttpStatusCode.NoContent, client.post("/api/auth/logout") { bearerAuth(ash) }.status)
        one.ends()
        two.table { !it.side("theirs").connected }
    }

    @Test
    fun `the server says it is still there`() = live(LiveTimes(ping = 50.milliseconds)) {
        enter(ash, openRoom()).until("ping")
    }

    @Test
    fun `the notice stream says when to look`() = live {
        invite(ash)
        eventually { assertTrue("event: live" in heard.getValue(brock)) }
    }

    @Test
    fun `an invitation waits for a battle against a friend to end`() = runBlocking {
        startMigratedPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                val insert = """
                    INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'a', 'x'), ('brock', 'b', 'x');
                    INSERT INTO friendships (user_id, friend_id, created_at) VALUES (1, 2, now()), (2, 1, now())
                """
                dataSource.connection.use { connection -> connection.createStatement().use { it.execute(insert) } }
                val database = Database.connect(dataSource)
                val hub = NoticeHub()
                val fighting = mutableSetOf(2L)
                val live = LiveTrades(
                    FriendRepository(database),
                    OfferRepository(database),
                    hub,
                    this,
                    LiveTimes(invitation = 30.seconds),
                    inFriendBattle = { it in fighting },
                )
                hub.register(2, "brock")

                val invited = assertIs<InviteResult.Invited>(live.invite(1, 2))
                assertNull(live.situation(2).invitation)
                assertNull(live.accept(2, invited.id))

                fighting.clear()
                live.friendBattleEnded(2)
                assertTrue(checkNotNull(live.situation(2).invitation).remaining > 29.seconds)

                // Whoever leaves takes it with them
                live.wentOffline(1)
                assertNull(live.situation(2).invitation)
                assertEquals(listOf("ash"), live.situation(2).cancelled.map { it.friend.username })
                coroutineContext.cancelChildren()
            }
        }
    }

    @Test
    fun `the allowed pages come from a list`() {
        assertEquals(setOf("https://a.example", "https://b.example"), liveOriginsOf(" https://a.example/, https://b.example,"))
        assertEquals(LOCAL_ORIGINS, liveOriginsOf(""))
    }

    /** The side of a table: what is on it. */
    private class Side(json: JsonObject) {
        val pokemon = json["pokemon"] as? JsonObject
        val confirmed = json.string("confirmed").toBoolean()
        val connected = json.string("connected").toBoolean()
    }

    private fun JsonObject.side(name: String) = Side(getValue(name).jsonObject)

    private class Live(
        private val api: ApplicationTestBuilder,
        private val dataSource: DataSource,
        private val scope: CoroutineScope,
        val ash: String,
        val brock: String,
    ) {
        val client = api.client
        private val sockets = api.createClient { install(WebSockets) }
        val heard = mutableMapOf<String, StringBuffer>()
        val haunter = giveCopy(1, 93, 0)
        val pikachu = giveCopy(2, 25, 0)

        suspend fun registerAndGetToken(name: String) = api.registerAndGetToken(name)

        suspend fun befriend(one: Pair<String, String>, two: Pair<String, String>) {
            api.postJson("/api/friends/requests", """{"username":"${two.second}"}""", one.first)
            api.postJson("/api/friends/requests", """{"username":"${one.second}"}""", two.first)
        }

        /** Opens the notice stream, which is what makes someone be online. */
        suspend fun online(token: String) {
            val opened = CompletableDeferred<Unit>()
            val text = heard.getOrPut(token) { StringBuffer() }
            scope.launch {
                client.prepareGet("/api/notices/stream") { bearerAuth(token) }.execute { response ->
                    val body = response.bodyAsChannel()
                    while (true) {
                        text.append(body.readLine() ?: break).append('\n')
                        opened.complete(Unit)
                    }
                }
            }
            withTimeout(10.seconds) { opened.await() }
        }

        suspend fun invite(token: String, friend: Any = 2): HttpResponse =
            client.post("/api/friends/$friend/live-trades") { bearerAuth(token) }

        suspend fun answer(token: String, id: String, how: String): HttpResponse =
            client.post("/api/friends/live-trades/$id/$how") { bearerAuth(token) }

        suspend fun situation(token: String): JsonObject =
            client.get("/api/friends/live-trades") { bearerAuth(token) }.jsonObject()

        suspend fun cancelledBy(token: String): List<String> = (situation(token).getValue("cancelled") as JsonArray)
            .map { it.jsonObject.getValue("friend").jsonObject.string("username") }

        /** Ash invites Brock, who accepts. */
        suspend fun openRoom(): String {
            val id = invite(ash).jsonObject().string("id")
            return answer(brock, id, "accept").jsonObject().string("room")
        }

        suspend fun connect(origin: String? = ORIGIN): Socket = Socket(
            sockets.webSocketSession("/api/friends/live") { origin?.let { header(HttpHeaders.Origin, it) } },
        )

        suspend fun enter(token: String, room: String, client: String = "tab-$token".take(20)): Socket =
            connect().also {
                it.say("""{"type":"auth","token":"$token"}""")
                it.say("""{"type":"join","room":"$room","client":"$client"}""")
            }

        /** Both offer what they have; answers the revision to confirm. */
        suspend fun offerBoth(one: Socket, two: Socket): Int {
            one.say("""{"type":"offer","copyId":$haunter}""")
            two.say("""{"type":"offer","copyId":$pikachu}""")
            val ready: (JsonObject) -> Boolean = {
                (it.getValue("mine").jsonObject["pokemon"] is JsonObject) &&
                    (it.getValue("theirs").jsonObject["pokemon"] is JsonObject)
            }
            one.table(ready)
            return two.table(ready).int("revision")
        }

        suspend fun box(token: String): List<Pair<Long, Int>> =
            client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies()
                .map { it.long("id") to it.int("pokemonId") }

        fun giveCopy(userId: Long, species: Int, slot: Int): Long = dataSource.connection.use { connection ->
            val ability = mapOf(93 to "levitate", 25 to "static", 7 to "torrent").getValue(species)
            connection.createStatement().use {
                val rows = it.executeQuery(
                    """
                    INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves)
                    VALUES ($userId, $species, 1, $slot, 20, 'hardy', '$ability', 'tackle') RETURNING id
                    """,
                )
                rows.next()
                rows.getLong(1)
            }
        }

        fun sql(text: String) {
            dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(text) } }
        }
    }

    private class Socket(private val session: DefaultClientWebSocketSession) {
        suspend fun say(text: String) = session.send(text)

        suspend fun close(reason: CloseReason) = session.close(reason)

        /** The next message of that type, skipping the others. */
        suspend fun until(type: String, which: (JsonObject) -> Boolean = { true }): JsonObject =
            withTimeout(10.seconds) {
                var found: JsonObject? = null
                while (found == null) {
                    val message = Json.parseToJsonElement((session.incoming.receive() as Frame.Text).readText()).jsonObject
                    if (message.string("type") == type && which(message)) found = message
                }
                found
            }

        suspend fun table(which: (JsonObject) -> Boolean) = until("trade", which)

        /** Waits for the server to close it. */
        suspend fun ends(): CloseReason? = withTimeout(10.seconds) {
            while (session.incoming.receiveCatching().isSuccess) continue
            session.closeReason.await()
        }
    }

    private suspend fun HttpResponse.code() = "${status.value} ${jsonObject().string("code")}"

    private suspend fun eventually(check: suspend () -> Unit) = withTimeout(10.seconds) {
        while (true) {
            try {
                return@withTimeout check()
            } catch (_: AssertionError) {
                delay(20)
            }
        }
    }

    private fun live(times: LiveTimes = LiveTimes(), block: suspend Live.() -> Unit) =
        withApi(liveTimes = times) { dataSource ->
            val ash = registerAndGetToken("ash")
            val brock = registerAndGetToken("brock")
            dataSource.connection.use { connection ->
                connection.createStatement().use { it.executeUpdate("DELETE FROM pokemon_copies") }
            }
            coroutineScope {
                Live(this@withApi, dataSource, this, ash, brock).run {
                    befriend(ash to "ash", brock to "brock")
                    online(ash)
                    online(brock)
                    block()
                }
                coroutineContext.cancelChildren()
            }
        }
}
