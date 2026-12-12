package dev.pokegame.captures

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.Rewards
import dev.pokegame.wallet.WalletRepository
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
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
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** How many copies of a Pokémon the user has after the request. */
@Serializable
data class CaptureResponse(val pokemonId: Int, val quantity: Int)

/** A story capture: the copies of the species, what it paid and the balance after it. */
@Serializable
data class CaptureRewardResponse(
    val pokemonId: Int,
    val quantity: Int,
    val earned: EarningsResponse,
    val wallet: WalletResponse,
)

@Serializable
data class CaptureListResponse(val captures: List<CaptureResponse>)

/** One copy and its slot: [box] starts at 1 and [slot] at 0, counting rows from the top left. */
@Serializable
data class CopyResponse(
    val id: Long,
    val pokemonId: Int,
    val capturedAt: String,
    val box: Int,
    val slot: Int,
    @SerialName("protected") val isProtected: Boolean,
    val shiny: Boolean,
    val working: Boolean,
)

/** Whether a copy is protected from being released. */
@Serializable
data class ProtectRequest(@SerialName("protected") val isProtected: Boolean)

/** Several copies to release together. */
@Serializable
data class ReleaseManyRequest(val copyIds: List<Long>)

/** Several copies that go together to a Box, from [slot] on. */
@Serializable
data class MoveManyRequest(val copyIds: List<Long>, val box: Int, val slot: Int)

/** Which Box to sort; every Box when it is missing. */
@Serializable
data class SortRequest(val box: Int? = null)

/** Where a copy goes: [box] starts at 1 and [slot] at 0. */
@Serializable
data class MoveRequest(val box: Int, val slot: Int)

@Serializable
data class CopyListResponse(val copies: List<CopyResponse>, val boxSize: Int)

/**
 * The Pokémon a visitor caught without an account, in the order of their Boxes, and the positions in
 * that list of the ones they protected and of the shiny ones.
 */
@Serializable
data class ImportRequest(
    val pokemonIds: List<Int>,
    val protectedIndexes: List<Int> = emptyList(),
    val shinyIndexes: List<Int> = emptyList(),
)

/** The most Pokémon one import takes, so a request cannot fill the database. */
const val MAX_IMPORT = 3000

/** The last Pokémon of the National Pokédex. */
const val MAX_POKEMON_ID = 1025

/** The most copies one request releases or moves: every slot of a hundred Boxes. */
const val MAX_COPIES = 3000

/** Only for logged in users, who see, add and release their own captures. */
fun Route.captureRoutes(captures: CaptureRepository, sessions: SessionRepository, wallets: WalletRepository) {
    /** Releasing pays what the configuration says, which is nothing for now */
    suspend fun payRelease(userId: Long) {
        val earnings = Rewards.release()
        if (earnings.total != Money()) {
            wallets.credit(userId, earnings)
        }
    }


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

            if (request.protectedIndexes.any { it !in request.pokemonIds.indices }) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("protectedIndexes must be positions of pokemonIds"))
                return@post
            }

            if (request.shinyIndexes.any { it !in request.pokemonIds.indices }) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("shinyIndexes must be positions of pokemonIds"))
                return@post
            }

            captures.importCopies(userId, request.pokemonIds, request.protectedIndexes.toSet(), request.shinyIndexes.toSet())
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
            val copyId = call.requireCopyId() ?: return@put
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
                MoveResult.WORKING -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_MOVE))
            }
        }

        // Moves several copies to the free slots of a Box from a slot on, keeping their order, and answers
        // with every copy like the list does; 409 when they do not fit, and then nothing moves
        post("/copies/move") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<MoveManyRequest>()
            val copyIds = call.requireCopyIds(request.copyIds) ?: return@post
            if (request.box < 1 || request.slot !in 0 until BOX_SIZE) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("box must be at least 1 and slot between 0 and ${BOX_SIZE - 1}"),
                )
                return@post
            }

            when (captures.moveCopies(userId, copyIds, request.box, request.slot)) {
                MoveManyResult.MOVED -> call.respond(captures.copyList(userId))
                MoveManyResult.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                MoveManyResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse("That Box does not exist yet"))
                MoveManyResult.NO_ROOM -> call.respond(HttpStatusCode.Conflict, ErrorResponse("Those copies do not fit in that Box"))
                MoveManyResult.WORKING -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_MOVE))
            }
        }

        // Releases several copies at once and answers with every copy left like the list does; none is
        // released when one of them is not the user's (404), is protected or works (409)
        post("/copies/release") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ReleaseManyRequest>()
            val copyIds = call.requireCopyIds(request.copyIds) ?: return@post

            when (captures.releaseCopies(userId, copyIds)) {
                ReleaseManyResult.RELEASED -> {
                    payRelease(userId)
                    call.respond(captures.copyList(userId))
                }
                ReleaseManyResult.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                ReleaseManyResult.PROTECTED -> call.respond(HttpStatusCode.Conflict, ErrorResponse(PROTECTED_COPY))
                ReleaseManyResult.WORKING -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_RELEASE))
            }
        }

        // Protects a copy from being released, or takes the protection off, and answers with every copy
        put("/copies/{copyId}/protected") {
            val userId = call.requireUserId(sessions) ?: return@put
            val copyId = call.requireCopyId() ?: return@put
            val request = call.receive<ProtectRequest>()

            if (captures.protectCopy(userId, copyId, request.isProtected)) {
                call.respond(captures.copyList(userId))
            } else {
                call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
            }
        }

        // Releases that copy and answers with the ones of its species left; 404 when it is not the user's
        // and 409 when it is protected or works on the farm
        delete("/copies/{copyId}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val copyId = call.requireCopyId() ?: return@delete

            when (val result = captures.releaseCopy(userId, copyId)) {
                is ReleaseCopyResult.Released -> {
                    payRelease(userId)
                    call.respond(CaptureResponse(result.left.pokemonId, result.left.quantity))
                }
                ReleaseCopyResult.NotFound -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                ReleaseCopyResult.Protected -> call.respond(HttpStatusCode.Conflict, ErrorResponse(PROTECTED_COPY))
                ReleaseCopyResult.Working -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_RELEASE))
            }
        }

        // 201 when a copy was added, and then the server pays for it (`?shiny=true` when it was shiny);
        // 200 when nothing changed because the legendary was already captured, which pays nothing.
        // The id is required; it is optional in the path only so that a missing one gets a 400
        put("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val pokemonId = call.requirePokemonId() ?: return@put
            val shiny = call.request.queryParameters["shiny"] == "true"

            val result = captures.save(userId, pokemonId, shiny)
            val (earned, balance) = if (result.added) {
                wallets.payStoryCapture(userId, pokemonId, shiny)
            } else {
                Earnings.NONE to wallets.balance(userId)
            }
            val status = if (result.added) HttpStatusCode.Created else HttpStatusCode.OK
            call.respond(status, CaptureRewardResponse(pokemonId, result.quantity, earned.toResponse(), balance.toResponse()))
        }

        // Releases the copy of the species captured last among the ones neither protected nor working and
        // answers with the ones left, also 200 with 0 when there were none; 409 when no copy left can be released
        delete("/{pokemonId?}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val pokemonId = call.requirePokemonId() ?: return@delete

            when (val result = captures.release(userId, pokemonId)) {
                is ReleaseSpeciesResult.Released -> {
                    payRelease(userId)
                    call.respond(CaptureResponse(pokemonId, result.left))
                }
                ReleaseSpeciesResult.Protected -> call.respond(HttpStatusCode.Conflict, ErrorResponse(PROTECTED_COPY))
                ReleaseSpeciesResult.Working -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_RELEASE))
            }
        }
    }
}

private suspend fun CaptureRepository.copyList(userId: Long) = CopyListResponse(
    findCopies(userId).map {
        CopyResponse(it.id, it.pokemonId, it.capturedAt.toString(), it.boxNumber, it.boxSlot, it.isProtected, it.shiny, it.working)
    },
    BOX_SIZE,
)

private const val PROTECTED_COPY = "A protected copy cannot be released"
private const val WORKING_RELEASE = "A Pokémon working on the farm cannot be released"
private const val WORKING_MOVE = "A Pokémon working on the farm cannot be moved"

/** The copy id in the path, or null after answering 400. */
private suspend fun RoutingCall.requireCopyId(): Long? {
    val copyId = parameters["copyId"]?.toLongOrNull()?.takeIf { it > 0 }
    if (copyId == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("copyId must be a positive integer"))
    }
    return copyId
}

/** The copy ids of a body without repeats, or null after answering 400. */
private suspend fun RoutingCall.requireCopyIds(copyIds: List<Long>): Set<Long>? {
    if (copyIds.isEmpty() || copyIds.size > MAX_COPIES || copyIds.any { it <= 0 }) {
        respond(
            HttpStatusCode.BadRequest,
            ErrorResponse("copyIds must be from 1 to $MAX_COPIES positive integers"),
        )
        return null
    }
    return copyIds.toCollection(LinkedHashSet())
}

/** The id in the path, or null after answering 400. */
private suspend fun RoutingCall.requirePokemonId(): Int? {
    val pokemonId = parameters["pokemonId"]?.toIntOrNull()?.takeIf { it > 0 }
    if (pokemonId == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("pokemonId is required and must be a positive integer"))
    }
    return pokemonId
}
