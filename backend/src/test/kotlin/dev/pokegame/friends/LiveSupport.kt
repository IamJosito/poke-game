package dev.pokegame.friends

import dev.pokegame.support.copies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.plugins.websocket.DefaultClientWebSocketSession
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.plugins.websocket.webSocketSession
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.HttpHeaders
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
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.time.Duration.Companion.seconds

internal const val ORIGIN = "http://localhost:4200"

/**
 * For the tests where both arrive and someone does not come back: it is also the time both have to
 * arrive in, and opening two connections takes hundreds of milliseconds on a busy machine.
 */
internal val SHORT_BACK = 2.seconds

/** Ash is user 1, with a Haunter, and Brock is user 2, with a Pikachu. They are friends and online. */
internal class Live(
    val api: ApplicationTestBuilder,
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

    fun count(query: String): Long = dataSource.connection.use { connection ->
        connection.createStatement().use {
            val rows = it.executeQuery(query)
            rows.next()
            rows.getLong(1)
        }
    }

    fun database() = Database.connect(dataSource)

    fun sql(text: String) {
        dataSource.connection.use { connection -> connection.createStatement().use { it.executeUpdate(text) } }
    }
}

internal class Socket(private val session: DefaultClientWebSocketSession) {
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

    /** Whatever comes next, but the signs of life. */
    suspend fun next(): JsonObject = withTimeout(10.seconds) {
        var message: JsonObject
        do {
            message = Json.parseToJsonElement((session.incoming.receive() as Frame.Text).readText()).jsonObject
        } while (message.string("type") == "ping")
        message
    }

    suspend fun table(which: (JsonObject) -> Boolean) = until("trade", which)

    /** Waits for the server to close it. */
    suspend fun ends(): CloseReason? = withTimeout(10.seconds) {
        while (session.incoming.receiveCatching().isSuccess) continue
        session.closeReason.await()
    }
}

internal suspend fun HttpResponse.code() = "${status.value} ${jsonObject().string("code")}"

internal suspend fun eventually(check: suspend () -> Unit) = withTimeout(10.seconds) {
    while (true) {
        try {
            return@withTimeout check()
        } catch (_: AssertionError) {
            delay(20)
        }
    }
}

internal fun live(times: LiveTimes = LiveTimes(), block: suspend Live.() -> Unit) =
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
