package dev.pokegame.users

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.patch
import kotlinx.serialization.Serializable

/** Only what is sent changes. */
@Serializable
class TrainerRequest(val trainerSprite: String? = null, val cardStyle: String? = null)

// The catalogs live in the frontend, so only the shape of the identifiers is checked here
private val spritePattern = Regex("[a-z0-9-]{1,64}")
private val stylePattern = Regex("[a-z0-9-]{1,32}")

/** How the logged in user's trainer looks. */
fun Route.trainerRoutes(users: UserRepository, sessions: SessionRepository) {
    patch("/api/trainer") {
        val userId = call.requireUserId(sessions) ?: return@patch
        val request = call.receive<TrainerRequest>()
        val error = validate(request)
        if (error != null) {
            call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
            return@patch
        }

        val user = users.updateAppearance(userId, request.trainerSprite, request.cardStyle)
        call.respond(checkNotNull(user) { "A session outlived its user" }.toResponse())
    }
}

private fun validate(request: TrainerRequest): String? = when {
    request.trainerSprite == null && request.cardStyle == null -> "trainerSprite or cardStyle is required"
    request.trainerSprite?.let { spritePattern.matches(it) } == false -> "trainerSprite is not valid"
    request.cardStyle?.let { stylePattern.matches(it) } == false -> "cardStyle is not valid"
    else -> null
}
