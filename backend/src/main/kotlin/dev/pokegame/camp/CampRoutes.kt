package dev.pokegame.camp

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class CampRequest(val copyId: Long)

fun Route.campRoutes(camps: CampRepository, sessions: SessionRepository) {
    route("/api/camp") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(camps.camp(userId))
        }
        put("/{place}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val place = call.parameters["place"]?.toIntOrNull() ?: 0
            val copyId = call.receive<CampRequest>().copyId
            when (val result = camps.put(userId, place, copyId)) {
                is CampResult.Changed -> call.respond(result.camp)
                CampResult.NoSuchPlace -> call.notFound("no such place")
                CampResult.NotFound -> call.notFound("copy not found")
                CampResult.Closed -> call.conflict("the camp is not yours", "CAMP_CLOSED")
                CampResult.PlaceTaken -> call.conflict("the place is taken", "PLACE_TAKEN")
                CampResult.AlreadyIn -> call.conflict("it is in the camp already", "ALREADY_IN_CAMP")
                CampResult.InTeam -> call.conflict("it is in the team", "IN_TEAM")
                CampResult.Reserved -> call.conflict("it is reserved for a friend", "COPY_RESERVED")
            }
        }
        delete("/{place}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            call.respond(camps.remove(userId, call.parameters["place"]?.toIntOrNull() ?: 0))
        }
    }
}

private suspend fun ApplicationCall.notFound(message: String) = respond(HttpStatusCode.NotFound, ErrorResponse(message))

private suspend fun ApplicationCall.conflict(message: String, code: String) =
    respond(HttpStatusCode.Conflict, CodedErrorResponse(message, code))
