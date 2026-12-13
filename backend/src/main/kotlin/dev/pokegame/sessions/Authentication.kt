package dev.pokegame.sessions

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.header
import io.ktor.server.response.respond
import dev.pokegame.users.Role
import java.time.Clock
import java.time.Duration
import java.time.Instant

private const val BEARER = "Bearer "

/** How long typing the password again opens the admin panel, for that session only. */
val ADMIN_CONFIRMATION: Duration = Duration.ofMinutes(15)

/** The token sent as `Authorization: Bearer <token>`, if any. */
fun ApplicationCall.sessionToken(): String? = request.headers[HttpHeaders.Authorization]
    ?.takeIf { it.startsWith(BEARER, ignoreCase = true) }
    ?.substring(BEARER.length)
    ?.trim()
    ?.takeIf { it.isNotEmpty() }

/**
 * The id of the logged in user. When there is none, it answers 401 and returns null, so
 * the route only has to stop.
 */
suspend fun ApplicationCall.requireUserId(sessions: SessionRepository): Long? {
    val userId = sessionToken()?.let { sessions.findUserId(it) }
    if (userId == null) {
        response.header(HttpHeaders.WWWAuthenticate, "Bearer")
        respond(HttpStatusCode.Unauthorized, ErrorResponse("login required"))
    }
    return userId
}

/**
 * The id of the logged in TESTER, with no need to type the password again: 401 without a session,
 * 403 when the account is not TESTER. When it answers an error it returns null, so the route only
 * has to stop.
 */
suspend fun ApplicationCall.requireTester(sessions: SessionRepository): Long? {
    val session = sessionToken()?.let { sessions.findSession(it) }
    when {
        session == null -> {
            response.header(HttpHeaders.WWWAuthenticate, "Bearer")
            respond(HttpStatusCode.Unauthorized, ErrorResponse("login required"))
        }

        session.role != Role.TESTER ->
            respond(HttpStatusCode.Forbidden, CodedErrorResponse("tester role required", "NOT_TESTER"))

        else -> return session.userId
    }
    return null
}

/** An admin request: the user, and the token of the session it came from. */
class AdminSession(val userId: Long, val token: String, val confirmedUntil: Instant?)

/**
 * Lets only an ADMIN through, read in the same query that checks the session: 401 without a
 * session, 403 when the account is not ADMIN and, when [confirmed] is required, 428 until the
 * password was typed again in this session less than [ADMIN_CONFIRMATION] ago. When it answers
 * an error it returns null, so the route only has to stop.
 */
suspend fun ApplicationCall.requireAdmin(
    sessions: SessionRepository,
    clock: Clock,
    confirmed: Boolean = true,
): AdminSession? {
    val token = sessionToken()
    val session = token?.let { sessions.findSession(it) }
    when {
        token == null || session == null -> {
            response.header(HttpHeaders.WWWAuthenticate, "Bearer")
            respond(HttpStatusCode.Unauthorized, ErrorResponse("login required"))
        }

        session.role != Role.ADMIN ->
            respond(HttpStatusCode.Forbidden, ErrorResponse("admin role required"))

        confirmed && session.adminConfirmedUntil?.isAfter(clock.instant()) != true ->
            respond(HttpStatusCode.PreconditionRequired, ErrorResponse("confirm your password first"))

        else -> return AdminSession(session.userId, token, session.adminConfirmedUntil)
    }
    return null
}
