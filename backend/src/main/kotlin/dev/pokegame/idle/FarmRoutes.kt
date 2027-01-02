package dev.pokegame.idle

import kotlinx.serialization.EncodeDefault
import dev.pokegame.ErrorResponse
import dev.pokegame.captures.MAX_COPIES
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class FarmTreeResponse(val slot: Int, val itemId: String, val secondsLeft: Int)

@Serializable
data class FarmWorkerResponse(val copyId: Long, val pokemonId: Int, val shiny: Boolean, val rarity: String)

@Serializable
data class FarmResponse(
    val trees: List<FarmTreeResponse>,
    val workers: List<FarmWorkerResponse>,
    val secondsPerTree: Int,
    val maxWorkers: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val autoHarvest: Boolean = false,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val fasterPercent: Int = 0,
)

@Serializable
data class HireRequest(val copyIds: List<Long>)

@Serializable
data class HarvestedResponse(val itemId: String, val quantity: Int)

@Serializable
data class CollectResponse(val collected: List<HarvestedResponse>, val farm: FarmResponse)

private fun FarmState.toResponse() = FarmResponse(
    trees.map { FarmTreeResponse(it.slot, it.itemId, it.secondsLeft) },
    workers.map { FarmWorkerResponse(it.copyId, it.pokemonId, it.shiny, it.rarity.name.lowercase()) },
    secondsPerTree,
    maxWorkers,
    autoHarvest,
    fasterPercent,
)

private fun CollectResult.Collected.toResponse() =
    CollectResponse(collected.map { HarvestedResponse(it.itemId, it.quantity) }, farm.toResponse())

/** The Apricorn farm, for users only. */
fun Route.farmRoutes(farms: FarmRepository, sessions: SessionRepository) {
    route("/api/idle/farm") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(farms.farm(userId).toResponse())
        }

        // 409 when a copy is not the user's, already works or is in the team, or there would be too many workers
        post("/workers") {
            val userId = call.requireUserId(sessions) ?: return@post
            val copyIds = call.receive<HireRequest>().copyIds
            if (copyIds.isEmpty() || copyIds.size > MAX_COPIES || copyIds.any { it <= 0 }) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("copyIds must be from 1 to $MAX_COPIES positive integers"),
                )
                return@post
            }

            val error = when (val result = farms.hire(userId, copyIds.toCollection(LinkedHashSet()))) {
                is HireResult.Hired -> return@post call.respond(result.farm.toResponse())
                HireResult.NotOwned -> "That copy does not exist"
                HireResult.AlreadyWorking -> "That copy already works on the farm"
                HireResult.InTeam -> "A Pokémon of the team cannot work on the farm"
                HireResult.Reserved -> "That Pokémon waits for the answer of a friend"
                is HireResult.TooMany -> "The farm has room for ${result.max} workers"
            }
            call.respond(HttpStatusCode.Conflict, ErrorResponse(error))
        }

        delete("/workers/{copyId}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val farm = call.parameters["copyId"]?.toLongOrNull()?.let { farms.dismiss(userId, it) }
            if (farm == null) {
                call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not work on the farm"))
            } else {
                call.respond(farm.toResponse())
            }
        }

        // 404 for a slot without tree and 409 when it is not ready or no more of its Apricorn fit
        post("/trees/{slot}/collect") {
            val userId = call.requireUserId(sessions) ?: return@post
            val slot = call.parameters["slot"]?.toIntOrNull()?.takeIf { it in Farm.TREES.indices }
            if (slot == null) {
                call.respond(HttpStatusCode.NotFound, ErrorResponse("That tree does not exist"))
                return@post
            }

            when (val result = farms.collect(userId, slot)) {
                is CollectResult.Collected -> call.respond(result.toResponse())
                CollectResult.NotReady ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("That tree is not ready yet"))
                CollectResult.Full ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("No more of that Apricorn fit"))
            }
        }

        // Collects every ready tree; the ones whose Apricorn does not fit stay as they are
        post("/collect") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(farms.collectAll(userId).toResponse())
        }
    }
}
