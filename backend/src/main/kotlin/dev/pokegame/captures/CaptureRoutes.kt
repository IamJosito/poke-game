package dev.pokegame.captures

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class CaptureResponse(val pokemonId: Int)

@Serializable
data class CaptureListResponse(val pokemonIds: List<Int>)

/** Only for logged in users, who see, add and release their own captures. */
fun Route.captureRoutes(captures: CaptureRepository, sessions: SessionRepository) {
    route("/api/captures") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(CaptureListResponse(captures.findAll(userId)))
        }

        // Idempotent: 201 the first time, 200 when it was already captured
        // The id is required; it is optional in the path only so that a missing one gets a 400
        put("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val pokemonId = call.requirePokemonId() ?: return@put

            val status = if (captures.save(userId, pokemonId)) HttpStatusCode.Created else HttpStatusCode.OK
            call.respond(status, CaptureResponse(pokemonId))
        }

        // Releases the Pokémon. Idempotent: also 204 when it was not captured
        delete("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val pokemonId = call.requirePokemonId() ?: return@delete

            captures.delete(userId, pokemonId)
            call.respond(HttpStatusCode.NoContent)
        }
    }
}

/** The id in the path, or null after answering 400. */
private suspend fun RoutingCall.requirePokemonId(): Int? {
    val pokemonId = parameters["pokemonId"]?.toIntOrNull()?.takeIf { it > 0 }
    if (pokemonId == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("pokemonId is required and must be a positive integer"))
    }
    return pokemonId
}
