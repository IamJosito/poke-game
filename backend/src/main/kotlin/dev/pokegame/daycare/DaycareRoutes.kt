package dev.pokegame.daycare

import dev.pokegame.CodedErrorResponse
import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class DaycareParentResponse(
    val copyId: Long,
    val pokemonId: Int,
    val shiny: Boolean,
    val gender: String?,
    val nickname: String?,
)

/** What will hatch is not told until it does */
@Serializable
data class DaycarePairResponse(
    val id: Long,
    val slot: Int,
    val parents: List<DaycareParentResponse>,
    val stage: String,
    val wins: Int,
    val needed: Int,
)

@Serializable
data class DaycareResponse(val slots: Int, val maxSlots: Int, val pairs: List<DaycarePairResponse>)

@Serializable
data class LeavePairRequest(val copyIds: List<Long>)

/** Each `From` is the copy of the parent the trait comes from */
@Serializable
data class HatchResponse(
    val copy: CopyResponse,
    val newSpecies: Boolean,
    val natureFrom: Long,
    val abilityFrom: Long?,
    val eggMoves: List<InheritedMove>,
    val daycare: DaycareResponse,
)

private fun PokemonCopy.toParent() = DaycareParentResponse(id, pokemonId, shiny, gender, nickname)

private fun DaycareState.toResponse() = DaycareResponse(
    slots,
    DaycareRules.MAX_SLOTS,
    pairs.map { pair ->
        DaycarePairResponse(
            pair.id,
            pair.slot,
            pair.parents.map { it.toParent() },
            pair.stage.name.lowercase(),
            pair.wins,
            pair.needed,
        )
    },
)

private suspend fun ApplicationCall.refuse(status: HttpStatusCode, error: String, code: String) =
    respond(status, CodedErrorResponse(error, code))

private suspend fun ApplicationCall.noSuchPair() =
    refuse(HttpStatusCode.NotFound, "That couple is not at the daycare", "PAIR_NOT_FOUND")

/** The daycare, for users only. */
fun Route.daycareRoutes(daycare: DaycareRepository, sessions: SessionRepository) {
    route("/api/daycare") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(daycare.daycare(userId).toResponse())
        }

        // 404 for a copy that is not the user's and 409 when they cannot be left, with why in the code
        post("/pairs") {
            val userId = call.requireUserId(sessions) ?: return@post
            val copyIds = call.receive<LeavePairRequest>().copyIds
            if (copyIds.size != 2 || copyIds.toSet().size != 2 || copyIds.any { it <= 0 }) {
                call.refuse(HttpStatusCode.BadRequest, "copyIds must be two different positive integers", "INVALID_PAIR")
                return@post
            }

            val conflict = HttpStatusCode.Conflict
            when (val result = daycare.leave(userId, copyIds[0], copyIds[1])) {
                is LeaveResult.Left -> call.respond(result.daycare.toResponse())
                LeaveResult.NotFound ->
                    call.refuse(HttpStatusCode.NotFound, "That copy does not exist", "COPY_NOT_FOUND")
                LeaveResult.NoFreeSlot -> call.refuse(conflict, "There is no free place in the daycare", "NO_FREE_SLOT")
                LeaveResult.Busy -> call.refuse(conflict, "That Pokémon is busy", "COPY_WORKING")
                LeaveResult.InTeam -> call.refuse(conflict, "A Pokémon of the team cannot stay", "COPY_IN_TEAM")
                LeaveResult.Reserved ->
                    call.refuse(conflict, "That Pokémon waits for the answer of a friend", "COPY_RESERVED")
                is LeaveResult.Incompatible -> call.refuse(conflict, "Those two cannot breed", result.block.code)
            }
        }

        delete("/pairs/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val state = call.parameters["id"]?.toLongOrNull()?.let { daycare.takeBack(userId, it) }
            if (state == null) call.noSuchPair() else call.respond(state.toResponse())
        }

        post("/pairs/{id}/hatch") {
            val userId = call.requireUserId(sessions) ?: return@post
            val pairId = call.parameters["id"]?.toLongOrNull() ?: return@post call.noSuchPair()
            when (val result = daycare.hatch(userId, pairId)) {
                is HatchResult.Hatched -> call.respond(
                    HatchResponse(
                        result.copy.toResponse(),
                        result.newSpecies,
                        result.hatchling.natureFrom,
                        result.hatchling.abilityFrom,
                        result.hatchling.moves,
                        result.daycare.toResponse(),
                    ),
                )
                HatchResult.NotFound -> call.noSuchPair()
                HatchResult.NotReady ->
                    call.refuse(HttpStatusCode.Conflict, "That egg is not ready yet", "EGG_NOT_READY")
                HatchResult.BoxesFull -> call.refuse(HttpStatusCode.Conflict, "The Boxes are full", "BOXES_FULL")
            }
        }
    }
}
