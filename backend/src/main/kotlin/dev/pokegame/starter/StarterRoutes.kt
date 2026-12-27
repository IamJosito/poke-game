package dev.pokegame.starter

import dev.pokegame.CodedErrorResponse
import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.toResponse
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

/** Whether the user has [chosen] their starter, and the [options] there are. */
@Serializable
data class StarterResponse(val chosen: Boolean, val options: List<Int>)

@Serializable
data class StarterRequest(val pokemonId: Int)

/** Where a starter went: to the team or, when it was full, to the Boxes */
enum class StarterPlace { TEAM, BOX }

@Serializable
data class ChosenStarterResponse(val copy: CopyResponse, val place: StarterPlace)

/** The starter of an account, chosen once; visitors have none. */
fun Route.starterRoutes(repository: StarterRepository, sessions: SessionRepository) {
    route("/api/starter") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(StarterResponse(repository.hasChosen(userId), STARTERS))
        }

        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val pokemonId = call.receive<StarterRequest>().pokemonId
            if (pokemonId !in STARTERS) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse("That Pokémon is not one of the starters", "NOT_A_STARTER"),
                )
                return@post
            }
            val copy = repository.choose(userId, pokemonId)
            if (copy == null) {
                call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("You have already chosen your starter", "STARTER_CHOSEN"),
                )
                return@post
            }
            val place = if (copy.teamSlot != null) StarterPlace.TEAM else StarterPlace.BOX
            call.respond(HttpStatusCode.Created, ChosenStarterResponse(copy.toResponse(), place))
        }
    }
}
