package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.sessions.SessionEndListener
import dev.pokegame.sessions.SessionExpiry
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.SessionToken
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.createRouteScopedPlugin
import io.ktor.server.application.install
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toKotlinDuration

/** Where the app runs in development. */
val LOCAL_ORIGINS = setOf("http://localhost:4200", "http://127.0.0.1:4200")

/** The largest message a browser can send, in bytes: the token is by far the longest thing in them. */
const val MAX_LIVE_MESSAGE = 1024L

/** The name a tab gives itself is a UUID. */
private const val MAX_CLIENT_NAME = 64

/** The addresses in [list], comma separated, or the local ones when there are none. */
fun liveOriginsOf(list: String): Set<String> = list.split(",")
    .map { it.trim().trimEnd('/') }
    .filter { it.isNotEmpty() }
    .toSet()
    .ifEmpty { LOCAL_ORIGINS }

@Serializable
data class LiveInvitedResponse(val id: String, val expiresInMs: Long)

@Serializable
data class LiveRoomResponse(val room: String)

@Serializable
data class LiveInvitationResponse(val id: String, val from: FriendResponse, val remainingMs: Long, val totalMs: Long)

@Serializable
data class LiveCancelledResponse(val id: String, val friend: FriendResponse)

/** What there is about the live trades and battles of a user right now. */
@Serializable
data class LiveSituationResponse(
    val invitation: LiveInvitationResponse?,
    /** The room of a trade where they have to be */
    val room: String?,
    val cancelled: List<LiveCancelledResponse>,
    /** The room of a battle where they have to be */
    val battle: String?,
    /** What their friends have just answered to their challenges */
    val answers: List<ChallengeAnswerResponse>,
)

/** The connections that are open, to close them with their session. */
class LiveSessions : SessionEndListener {
    private class Open(val userId: Long, val sessionKey: String, val close: () -> Unit)

    private val open = ConcurrentHashMap.newKeySet<Open>()

    /** Runs [block] while [close] is called if the session ends. Answers whatever it does. */
    suspend fun <T> watch(userId: Long, sessionKey: String, close: () -> Unit, block: suspend () -> T): T {
        val entry = Open(userId, sessionKey, close)
        open += entry
        try {
            return block()
        } finally {
            open -= entry
        }
    }

    override fun sessionEnded(sessionKey: String) = open.filter { it.sessionKey == sessionKey }.forEach { it.close() }

    override fun userSessionsEnded(userId: Long, keptSessionKey: String?) =
        open.filter { it.userId == userId && it.sessionKey != keptSessionKey }.forEach { it.close() }
}

/** Only the pages of [origins] get to connect: a browser always says where the page came from. */
private fun originCheck(origins: Set<String>) = createRouteScopedPlugin("LiveOrigins") {
    onCall { call ->
        if (call.request.headers[HttpHeaders.Origin] !in origins) {
            call.respond(HttpStatusCode.Forbidden, ErrorResponse("origin not allowed"))
        }
    }
}

/**
 * The live trades between friends. Inviting and answering go over HTTP, and the notice stream says
 * when to ask for the situation again; the room itself, also that of a battle, is a WebSocket, open
 * only while in it.
 */
fun Route.liveRoutes(
    live: LiveTrades,
    battles: LiveBattles,
    sessions: SessionRepository,
    liveSessions: LiveSessions,
    hub: NoticeHub,
    origins: Set<String>,
) {
    route("/api/friends") {
        get("/live-trades") {
            val userId = call.requireUserId(sessions) ?: return@get
            val (invitation, room, cancelled) = live.situation(userId)
            val (battle, answers) = battles.situation(userId)
            call.respond(
                LiveSituationResponse(
                    invitation?.let {
                        LiveInvitationResponse(
                            it.id,
                            it.from.toResponse(hub),
                            it.remaining.inWholeMilliseconds,
                            it.total.inWholeMilliseconds,
                        )
                    },
                    room,
                    cancelled.map { LiveCancelledResponse(it.id, it.friend.toResponse(hub)) },
                    battle,
                    answers.map { it.toResponse(hub) },
                ),
            )
        }

        post("/{id}/live-trades") {
            val userId = call.requireUserId(sessions) ?: return@post
            val result = call.pathId()?.takeIf { it != userId }?.let { live.invite(userId, it) }
            when (result) {
                is InviteResult.Invited -> call.respond(
                    HttpStatusCode.Created,
                    LiveInvitedResponse(result.id, result.expiresIn.inWholeMilliseconds),
                )

                null, InviteResult.NotFriends -> call.respondNotFriends()
                InviteResult.Offline ->
                    call.respond(HttpStatusCode.Conflict, CodedErrorResponse("they are offline", "FRIEND_OFFLINE"))

                is InviteResult.Busy -> call.respond(
                    HttpStatusCode.Conflict,
                    if (result.self) {
                        CodedErrorResponse("you have another trade going on", "BUSY")
                    } else {
                        CodedErrorResponse("they have another trade going on", "FRIEND_BUSY")
                    },
                )
            }
        }

        post("/live-trades/{id}/accept") {
            val userId = call.requireUserId(sessions) ?: return@post
            val room = live.accept(userId, call.parameters["id"].orEmpty())
                ?: return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("invitation not found"))
            call.respond(LiveRoomResponse(room))
        }

        post("/live-trades/{id}/reject") {
            val userId = call.requireUserId(sessions) ?: return@post
            if (!live.reject(userId, call.parameters["id"].orEmpty())) {
                return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("invitation not found"))
            }
            call.respond(HttpStatusCode.NoContent)
        }

        route("/live") {
            install(originCheck(origins))
            webSocket {
                serveLive(live.times, sessions, liveSessions) { userId, room ->
                    live.room(userId, room) ?: battles.room(userId, room)
                }
            }
        }
    }
}

/** The next message of the browser, or null when it is not one or the connection ended. */
private suspend fun DefaultWebSocketServerSession.nextCommand(): LiveCommand? =
    (incoming.receiveCatching().getOrNull() as? Frame.Text)?.let { liveCommandOf(it.readText()) }

private suspend fun DefaultWebSocketServerSession.refuse(why: String) =
    close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, why))

private suspend fun DefaultWebSocketServerSession.serveLive(
    times: LiveTimes,
    sessions: SessionRepository,
    liveSessions: LiveSessions,
    roomOf: (userId: Long, room: String) -> LiveRoom?,
) {
    // Who does not say who they are at once is not waited for
    val first = withTimeoutOrNull(times.authentication) { nextCommand() as? LiveCommand.Authenticate }
        ?: return refuse("login required")
    val session = sessions.findExpiry(first.token) ?: return refuse("login required")
    val join = withTimeoutOrNull(times.authentication) { nextCommand() as? LiveCommand.Join }
        ?: return refuse("room required")
    if (join.client.isEmpty() || join.client.length > MAX_CLIENT_NAME) return refuse("room required")

    val connection = LiveConnection(session.userId, join.client)
    liveSessions.watch(session.userId, SessionToken.hash(first.token), connection::close) {
        // Asked again once it is watched: it may have logged out meanwhile
        if (sessions.findExpiry(first.token) == null) return@watch refuse("login required")
        val room = roomOf(session.userId, join.room)
        var settled = false
        try {
            // Coming back may finish a trade or start a battle, even if the connection is cut meanwhile
            val refused = when {
                room == null -> LiveError.NO_ROOM
                !withContext(NonCancellable) { room.join(connection) } -> LiveError.ALREADY_OPEN
                else -> null
            }
            if (room == null || refused != null) {
                send(Frame.Text(LiveEvent.Failed(checkNotNull(refused)).toText()))
                return@watch close()
            }
            withTimeoutOrNull(session.lifetime()) { talk(connection, room, times.ping) }
            settled = withTimeoutOrNull(CLOSE_WAIT) { closeReason.await() }?.knownReason == CloseReason.Codes.NORMAL
        } finally {
            // Also when the connection was cut. It does nothing for one that did not get in
            withContext(NonCancellable) { room?.leave(connection, settled) }
        }
    }
}

private val CLOSE_WAIT = 1.seconds

/** The database sets the expiry with its own clock, which is the real time too. */
private fun SessionExpiry.lifetime() = java.time.Duration.between(Instant.now(), expiresAt).toKotlinDuration()

/** Until the browser goes or the server has nothing else to say. */
private suspend fun DefaultWebSocketServerSession.talk(connection: LiveConnection, room: LiveRoom, ping: Duration) =
    coroutineScope {
        val pings = launch {
            while (isActive) {
                delay(ping)
                connection.tell(LiveEvent.Ping)
            }
        }
        val listening = launch {
            for (frame in incoming) {
                val command = (frame as? Frame.Text)?.let { liveCommandOf(it.readText()) }
                if (command == null) {
                    connection.tell(LiveEvent.Failed(LiveError.INVALID))
                } else {
                    // What started ends, even if who caused it goes meanwhile
                    withContext(NonCancellable) { room.receive(connection, command) }
                }
            }
            connection.close()
        }
        for (event in connection.outbox) send(Frame.Text(event.toText()))
        pings.cancel()
        listening.cancel()
        close()
    }
