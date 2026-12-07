package dev.pokegame.captures

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** How many copies of a Pokémon the user has after the request. */
@Serializable
data class CaptureResponse(val pokemonId: Int, val quantity: Int)

@Serializable
data class CaptureListResponse(val captures: List<CaptureResponse>)

/** One copy and its slot: [box] starts at 1 and [slot] at 0, counting rows from the top left. */
@Serializable
data class CopyResponse(val id: Long, val pokemonId: Int, val capturedAt: String, val box: Int, val slot: Int)

/** Which Box to sort; every Box when it is missing. */
@Serializable
data class SortRequest(val box: Int? = null)

/** Where a copy goes: [box] starts at 1 and [slot] at 0. */
@Serializable
data class MoveRequest(val box: Int, val slot: Int)

@Serializable
data class CopyListResponse(val copies: List<CopyResponse>, val boxSize: Int)

/** The Pokémon a visitor caught without an account, in the order of their Boxes. */
@Serializable
data class ImportRequest(val pokemonIds: List<Int>)

/** The most Pokémon one import takes, so a request cannot fill the database. */
const val MAX_IMPORT = 3000

/** The last Pokémon of the National Pokédex. */
const val MAX_POKEMON_ID = 1025

/** Only for logged in users, who see, add and release their own captures. */
fun Route.captureRoutes(captures: CaptureRepository, sessions: SessionRepository) {
    route("/api/captures") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val owned = captures.findAll(userId).map { CaptureResponse(it.pokemonId, it.quantity) }
            call.respond(CaptureListResponse(owned))
        }

        // Every copy with its slot in the Boxes, in the order of the Boxes
        get("/copies") {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(captures.copyList(userId))
        }

        // Adds what a visitor caught before logging in or signing up, and answers with every copy like the list does
        post("/import") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ImportRequest>()
            if (request.pokemonIds.size > MAX_IMPORT || request.pokemonIds.any { it !in 1..MAX_POKEMON_ID }) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("pokemonIds must be at most $MAX_IMPORT numbers between 1 and $MAX_POKEMON_ID"),
                )
                return@post
            }

            captures.importCopies(userId, request.pokemonIds)
            call.respond(captures.copyList(userId))
        }

        // Sorts one Box, or all of them when no box is sent, and answers with every copy like the list does
        post("/copies/sort") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<SortRequest>()
            if (request.box != null && request.box < 1) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("box must be at least 1"))
                return@post
            }

            when (captures.sortCopies(userId, request.box)) {
                SortResult.SORTED -> call.respond(captures.copyList(userId))
                SortResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse("That Box does not exist yet"))
            }
        }

        // Moves a copy to a slot of a Box the user already has, swapping with the copy that was there,
        // and answers with every copy like the list does; 404 when it is not the user's
        put("/copies/{copyId}/position") {
            val userId = call.requireUserId(sessions) ?: return@put
            val copyId = call.parameters["copyId"]?.toLongOrNull()?.takeIf { it > 0 }
            if (copyId == null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("copyId must be a positive integer"))
                return@put
            }
            val target = call.receive<MoveRequest>()
            if (target.box < 1 || target.slot !in 0 until BOX_SIZE) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("box must be at least 1 and slot between 0 and ${BOX_SIZE - 1}"),
                )
                return@put
            }

            when (captures.moveCopy(userId, copyId, target.box, target.slot)) {
                MoveResult.MOVED -> call.respond(captures.copyList(userId))
                MoveResult.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                MoveResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse("That Box does not exist yet"))
            }
        }

        // Releases that copy and answers with the ones of its species left; 404 when it is not the user's
        delete("/copies/{copyId}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val copyId = call.parameters["copyId"]?.toLongOrNull()?.takeIf { it > 0 }
            if (copyId == null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("copyId must be a positive integer"))
                return@delete
            }

            val left = captures.releaseCopy(userId, copyId)
            if (left == null) {
                call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
            } else {
                call.respond(CaptureResponse(left.pokemonId, left.quantity))
            }
        }

        // 201 when a copy was added; 200 when nothing changed because the legendary was already captured
        // The id is required; it is optional in the path only so that a missing one gets a 400
        put("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val pokemonId = call.requirePokemonId() ?: return@put

            val result = captures.save(userId, pokemonId)
            val status = if (result.added) HttpStatusCode.Created else HttpStatusCode.OK
            call.respond(status, CaptureResponse(pokemonId, result.quantity))
        }

        // Releases the copy of the species captured last and answers with the ones left, also 200 with 0 when there were none
        delete("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val pokemonId = call.requirePokemonId() ?: return@delete

            call.respond(CaptureResponse(pokemonId, captures.release(userId, pokemonId)))
        }
    }
}

private suspend fun CaptureRepository.copyList(userId: Long) = CopyListResponse(
    findCopies(userId).map { CopyResponse(it.id, it.pokemonId, it.capturedAt.toString(), it.boxNumber, it.boxSlot) },
    BOX_SIZE,
)

/** The id in the path, or null after answering 400. */
private suspend fun RoutingCall.requirePokemonId(): Int? {
    val pokemonId = parameters["pokemonId"]?.toIntOrNull()?.takeIf { it > 0 }
    if (pokemonId == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("pokemonId is required and must be a positive integer"))
    }
    return pokemonId
}
