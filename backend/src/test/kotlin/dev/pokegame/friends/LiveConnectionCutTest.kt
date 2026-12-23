package dev.pokegame.friends

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.notices.NoticeHub
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.support.int
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startMigratedPostgres
import dev.pokegame.support.string
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import java.net.URI
import java.net.http.HttpClient
import java.net.http.WebSocket
import java.util.concurrent.CompletionStage
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

/** On the server of production, as the one for tests does not cut a connection like the network does. */
class LiveConnectionCutTest {
    @Test
    fun `a trade that began ends for both, even if who came back is cut off meanwhile`() = room { ash, brock ->
        val one = connect(ash)
        val two = connect(brock)
        one.say("""{"type":"offer","copyId":${copyOf(1)}}""")
        two.say("""{"type":"offer","copyId":${copyOf(2)}}""")
        val revision = one.until("trade") { it["mine"].hasPokemon() && it["theirs"].hasPokemon() }.int("revision")
        two.say("""{"type":"confirm","revision":$revision}""")
        one.until("trade") { it.getValue("theirs").jsonObject.string("confirmed") == "true" }
        two.cut()
        one.until("trade") { it.getValue("theirs").jsonObject.string("connected") == "false" }
        one.say("""{"type":"confirm","revision":$revision}""")
        one.until("trade") { it.getValue("mine").jsonObject.string("confirmed") == "true" }

        // The swap starts when Brock is back, and waits for the users held here
        dataSource.connection.use { holder ->
            holder.autoCommit = false
            holder.createStatement().use { it.executeQuery("SELECT id FROM users FOR NO KEY UPDATE") }
            val back = connect(brock)
            eventually { waitingForLocks() == 1 }
            back.cut()
            Thread.sleep(500)
            holder.rollback()
        }

        assertEquals(25, one.until("traded").getValue("received").jsonObject.getValue("copy").jsonObject.int("pokemonId"))
        assertEquals(listOf(1L to 25, 2L to 94), owners())
        // Who was cut off finds out how it ended
        assertEquals(93, connect(brock).until("traded").getValue("received").jsonObject.int("evolvedFrom"))
    }

    private fun Any?.hasPokemon() = (this as JsonObject)["pokemon"] is JsonObject

    private class Setup(val dataSource: DataSource, val port: Int, val room: String) {
        fun connect(token: String) = Browser(port).also {
            it.say("""{"type":"auth","token":"$token"}""")
            it.say("""{"type":"join","room":"$room","client":"$token"}""")
        }

        fun copyOf(userId: Long): Long = rows("SELECT id, 0 FROM pokemon_copies WHERE user_id = $userId").single().first

        fun owners() = rows("SELECT user_id, pokemon_id FROM pokemon_copies ORDER BY user_id")

        fun waitingForLocks() = rows(
            "SELECT 0, count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
        ).single().second

        private fun rows(query: String): List<Pair<Long, Int>> = dataSource.connection.use { connection ->
            connection.createStatement().use {
                val rows = it.executeQuery(query)
                buildList { while (rows.next()) add(rows.getLong(1) to rows.getInt(2)) }
            }
        }

        fun eventually(check: () -> Boolean) {
            val end = System.nanoTime() + 10_000_000_000
            while (!check()) {
                assertTrue(System.nanoTime() < end, "it never happened")
                Thread.sleep(20)
            }
        }
    }

    private class Browser(port: Int) : WebSocket.Listener {
        private val messages = LinkedBlockingQueue<JsonObject>()
        private val text = StringBuilder()
        private val socket = HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY).build()
            .newWebSocketBuilder()
            .header("Origin", LOCAL_ORIGINS.first())
            .buildAsync(URI("ws://127.0.0.1:$port/api/friends/live"), this)
            .get(10, TimeUnit.SECONDS)

        override fun onText(webSocket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
            text.append(data)
            if (last) {
                messages += Json.parseToJsonElement(text.toString()).jsonObject
                text.clear()
            }
            webSocket.request(1)
            return null
        }

        fun say(message: String) {
            socket.sendText(message, true).get(10, TimeUnit.SECONDS)
        }

        /** Without a word, as when the network is lost. */
        fun cut() = socket.abort()

        fun until(type: String, which: (JsonObject) -> Boolean = { true }): JsonObject {
            while (true) {
                val message = assertNotNull(messages.poll(10, TimeUnit.SECONDS), "no $type arrived")
                if (message.string("type") == type && which(message)) return message
            }
        }
    }

    /** Ash (1) with a Haunter and Brock (2) with a Pikachu, in a room. */
    private fun room(block: Setup.(ash: String, brock: String) -> Unit) = startMigratedPostgres().use { postgres ->
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            val insert = """
                INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'a', 'x'), ('brock', 'b', 'x');
                INSERT INTO friendships (user_id, friend_id, created_at) VALUES (1, 2, now()), (2, 1, now());
                INSERT INTO pokemon_copies (user_id, pokemon_id, box_number, box_slot, level, nature, ability, moves)
                VALUES (1, 93, 1, 0, 20, 'hardy', 'levitate', 'lick'), (2, 25, 1, 0, 20, 'hardy', 'static', 'tackle')
            """
            dataSource.connection.use { connection -> connection.createStatement().use { it.execute(insert) } }
            val database = Database.connect(dataSource)
            val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
            val hub = NoticeHub(scope)
            val sessions = SessionRepository(database)
            val friends = FriendRepository(database)
            val live = LiveTrades(friends, OfferRepository(database), hub, scope, LiveTimes(back = 5.seconds))
            val battles = LiveBattles(friends, FriendTeamRepository(database), FriendBattleRepository(database), live, hub, scope)
            val server = embeddedServer(Netty, port = 0, host = "127.0.0.1") {
                install(WebSockets) {
                    pingPeriod = 200.milliseconds
                    timeout = 400.milliseconds
                }
                routing { liveRoutes(live, battles, sessions, LiveSessions(), hub, LOCAL_ORIGINS) }
            }
            try {
                val (ash, brock, setup) = runBlocking {
                    server.start()
                    hub.register(1, "ash")
                    hub.register(2, "brock")
                    val invited = assertIs<InviteResult.Invited>(live.invite(1, 2))
                    val room = checkNotNull(live.accept(2, invited.id))
                    val port = server.engine.resolvedConnectors().first().port
                    Triple(sessions.create(1), sessions.create(2), Setup(dataSource, port, room))
                }
                setup.block(ash, brock)
            } finally {
                server.stop(0, 0)
                scope.cancel()
            }
        }
    }
}
