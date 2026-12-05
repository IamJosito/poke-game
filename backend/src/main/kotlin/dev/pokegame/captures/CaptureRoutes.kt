package dev.pokegame.captures

import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class CaptureResponse(val pokemonId: Int)

@Serializable
data class CaptureListResponse(val pokemonIds: List<Int>)

@Serializable
data class ErrorResponse(val error: String)

fun Route.captureRoutes(captures: CaptureRepository) {
    route("/api/captures") {
        get {
            call.respond(CaptureListResponse(captures.findAll()))
        }

        // Idempotent: 201 the first time, 200 when it was already captured
        // The id is required; it is optional in the path only so that a missing one gets a 400
        put("/{pokemonId?}") {
            val pokemonId = call.parameters["pokemonId"]?.toIntOrNull()?.takeIf { it > 0 }
            if (pokemonId == null) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("pokemonId is required and must be a positive integer"),
                )
                return@put
            }

            val status = if (captures.save(pokemonId)) HttpStatusCode.Created else HttpStatusCode.OK
            call.respond(status, CaptureResponse(pokemonId))
        }
    }
}
