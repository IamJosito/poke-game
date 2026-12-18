package dev.pokegame.reputation

import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** Where the user stands: [points] inside [level], [next] needed to pass it, [saved] waiting for a medal. */
@Serializable
data class ReputationResponse(val level: Int, val points: Int, val next: Int, val locked: Boolean, val saved: Int)

fun ReputationState.toResponse() = ReputationResponse(level, points, next, locked, saved)

/** The reputation of an account; visitors have none. */
fun Route.reputationRoutes(reputation: ReputationRepository, sessions: SessionRepository) {
    route("/api/reputation") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(reputation.reputation(userId).toResponse())
        }

        // The story streak is lost: a Pokémon got away or the player left the minigame
        post("/streak/reset") {
            val userId = call.requireUserId(sessions) ?: return@post
            reputation.resetStreak(userId)
            call.respond(HttpStatusCode.NoContent)
        }
    }
}
