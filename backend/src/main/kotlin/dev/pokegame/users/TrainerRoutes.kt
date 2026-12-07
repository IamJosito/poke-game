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
class TrainerRequest(val trainerSprite: String? = null, val cardStyle: String? = null, val language: String? = null)

// The catalogs live in the frontend, so only the shape of the identifiers is checked here
private val spritePattern = Regex("[a-z0-9-]{1,64}")
private val stylePattern = Regex("[a-z0-9-]{1,32}")

/** The languages the app is translated to. */
val LANGUAGES = setOf("en", "es")

/** How the logged in user's trainer looks, and the language they use the app in. */
fun Route.trainerRoutes(users: UserRepository, sessions: SessionRepository) {
    patch("/api/trainer") {
        val userId = call.requireUserId(sessions) ?: return@patch
        val request = call.receive<TrainerRequest>()
        val error = validate(request)
        if (error != null) {
            call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
            return@patch
        }

        val user = users.updateAppearance(userId, request.trainerSprite, request.cardStyle, request.language)
        call.respond(checkNotNull(user) { "A session outlived its user" }.toResponse())
    }
}

private fun validate(request: TrainerRequest): String? = when {
    request.trainerSprite == null && request.cardStyle == null && request.language == null ->
        "trainerSprite, cardStyle or language is required"
    request.trainerSprite?.let { spritePattern.matches(it) } == false -> "trainerSprite is not valid"
    request.cardStyle?.let { stylePattern.matches(it) } == false -> "cardStyle is not valid"
    request.language?.let { it in LANGUAGES } == false -> "language must be one of ${LANGUAGES.joinToString()}"
    else -> null
}
