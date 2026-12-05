package dev.pokegame.sessions

import dev.pokegame.ErrorResponse
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.header
import io.ktor.server.response.respond

private const val BEARER = "Bearer "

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
