package dev.pokegame.notices

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.SessionToken
import dev.pokegame.sessions.requireUserId
import dev.pokegame.sessions.sessionToken
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.http.HttpRequestLifecycle
import io.ktor.server.request.header
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondTextWriter
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.time.Instant
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toKotlinDuration

@Serializable
data class NoticesResponse(val notices: List<JsonObject>)

@Serializable
data class ReadNoticesRequest(val ids: List<Long>)

/** Ids a request may mark as read at once. */
const val MAX_READ_IDS = 1000

/** How often an open stream says it is still there, so proxies do not close it. */
val NOTICE_PING: Duration = 25.seconds

/** The header with the name a tab gives itself, so its activity goes away with its stream. */
const val TAB_HEADER = "X-Tab"

/** A UUID, or something as long; a longer one is cut. */
private const val MAX_TAB_NAME = 64

internal fun ApplicationCall.tabName(): String = request.header(TAB_HEADER)?.take(MAX_TAB_NAME) ?: NO_TAB

internal const val PING_LINE = ": ping\n\n"
internal const val NOTICE_EVENT = "event: notice\ndata: {}\n\n"
internal const val PRICES_EVENT = "event: prices\ndata: {}\n\n"
internal const val FRIENDS_EVENT = "event: friends\ndata: {}\n\n"
internal const val LIVE_EVENT = "event: live\ndata: {}\n\n"

/**
 * The notices of the user logged in: what admins gave them and resets. The stream only says
 * "there is something new"; the browser then asks for the list. It also says when the prices
 * change and when something about the friends or their live trades does, which the browser asks for too.
 */
fun Route.noticeRoutes(notices: NoticeRepository, sessions: SessionRepository, hub: NoticeHub) {
    route("/api/notices") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(NoticesResponse(notices.unread(userId)))
        }

        post("/read") {
            val userId = call.requireUserId(sessions) ?: return@post
            val ids = call.receive<ReadNoticesRequest>().ids
            if (ids.size > MAX_READ_IDS) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("at most $MAX_READ_IDS ids at once"))
                return@post
            }
            notices.markRead(userId, ids.toSet())
            call.respond(HttpStatusCode.NoContent)
        }

        route("/stream") {
            // A closed browser ends its stream right away, not when the next ping fails: who is
            // online depends on it
            install(HttpRequestLifecycle) { cancelCallOnClose = true }

            // Checks the session once; while open it waits on the hub only, without the database
            get {
                val token = call.sessionToken()
                val session = token?.let { sessions.findExpiry(it) }
                if (token == null || session == null) {
                    call.response.header(HttpHeaders.WWWAuthenticate, "Bearer")
                    call.respond(HttpStatusCode.Unauthorized, ErrorResponse("login required"))
                    return@get
                }
                // The database sets the expiry with its own clock, which is the real time too
                val lifetime = java.time.Duration.between(Instant.now(), session.expiresAt).toKotlinDuration()
                val sessionKey = SessionToken.hash(token)
                val tab = call.tabName()
                call.response.header(HttpHeaders.CacheControl, "no-cache")
                call.response.header("X-Accel-Buffering", "no")
                // The writer runs after respondTextWriter returns, so the stream registers in it. It is
                // registered before the first ping: a notice given after that ping is never missed.
                call.respondTextWriter(ContentType.Text.EventStream) {
                    val connection = hub.register(session.userId, sessionKey, tab)
                    try {
                        streamNotices(connection, lifetime) {
                            write(it)
                            flush()
                        }
                    } finally {
                        hub.unregister(connection)
                    }
                }
            }
        }
    }
}

/**
 * Writes a ping at once and every [ping], and an event for what each signal tells, until the session
 * ends: its [lifetime] runs out or it logs out (the hub closes the connection). Then it returns.
 */
internal suspend fun streamNotices(
    connection: NoticeConnection,
    lifetime: Duration,
    ping: Duration = NOTICE_PING,
    write: suspend (String) -> Unit,
) {
    write(PING_LINE)
    // Cancelled when the session expires; otherwise it returns once the hub closes the connection
    withTimeoutOrNull(lifetime) {
        while (true) {
            val signal = withTimeoutOrNull(ping) { connection.signals.receiveCatching() }
            when {
                signal == null -> write(PING_LINE)
                signal.isClosed -> return@withTimeoutOrNull
                else -> {
                    if (connection.takeNotice()) write(NOTICE_EVENT)
                    if (connection.takePrices()) write(PRICES_EVENT)
                    if (connection.takeFriends()) write(FRIENDS_EVENT)
                    if (connection.takeLive()) write(LIVE_EVENT)
                }
            }
        }
    }
}
