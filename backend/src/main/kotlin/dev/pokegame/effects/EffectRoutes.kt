package dev.pokegame.effects

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** Throw effects, as `<kind>.<style>`: `impact.flash`, `burst.rain`. */
@Serializable
data class SeenEffectsBody(val effects: List<String>)

/** What an effect looks like: one of the four kinds of a throw and a style in lower case. */
private val EFFECT = Regex("""^(flight|trail|impact|burst)\.[a-z]{1,30}$""")

/** More than every effect there is, so a request cannot grow the table without bound. */
const val MAX_EFFECTS_PER_REQUEST = 64

/**
 * The throw effects a user has seen, which the effect guide shows on any device. The browser says
 * which it came across; they are never taken away.
 */
fun Route.effectRoutes(effects: SeenEffectRepository, sessions: SessionRepository) {
    route("/api/effects") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(SeenEffectsBody(effects.seen(userId)))
        }

        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val seen = call.receive<SeenEffectsBody>().effects.toSet()
            if (seen.size > MAX_EFFECTS_PER_REQUEST || !seen.all { EFFECT.matches(it) }) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("Unknown throw effects"))
                return@post
            }
            call.respond(SeenEffectsBody(effects.see(userId, seen)))
        }
    }
}
