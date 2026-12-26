package dev.pokegame.captures

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.prices.PriceRepository
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.GuestWalletSigner
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.Rewards
import dev.pokegame.wallet.WalletRepository
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse as walletResponse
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

@Serializable
data class CaptureListResponse(val captures: List<CaptureResponse>)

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
data class TeamTarget(val box: Int, val slot: Int)

/** The whole team in order, and where the copies leaving it go. */
@Serializable
data class TeamRequest(val copyIds: List<Long>, val to: TeamTarget? = null)

/** A null or blank [nickname] takes it off. */
@Serializable
data class NicknameRequest(val nickname: String?)

/** The item to hold; null takes it off. */
@Serializable
data class HeldItemRequest(val itemId: String?)

/** The stat points in the order of [StatBlock], the four moves (null for an empty one), nature and ability. */
@Serializable
data class TrainingRequest(val points: List<Int>, val moves: List<String?>, val nature: String, val ability: String)

/** The copy after training and what is left in the wallet. */
@Serializable
data class TrainingResponse(val copy: CopyResponse, val balance: WalletResponse)

@Serializable
data class CopyListResponse(val copies: List<CopyResponse>, val boxSize: Int, val boxes: Int)

/** Every copy, and how many of the imported ones did not fit in the Boxes. */
@Serializable
data class ImportResponse(
    val copies: List<CopyResponse>,
    val boxSize: Int,
    val boxes: Int,
    val notStored: Int,
    /** The seals of the ones not stored, for the browser to keep */
    val notStoredSeals: List<String>,
)

/**
 * A copy a visitor caught, as the server sealed it, and what they did with it: protect it, give it a
 * nickname or put it in their team.
 */
@Serializable
data class ImportCopyRequest(
    val seal: String,
    @SerialName("protected") val isProtected: Boolean = false,
    val nickname: String? = null,
    val teamSlot: Int? = null,
)

/** The Pokémon a visitor caught without an account, in the order of their Boxes. */
@Serializable
data class ImportRequest(val copies: List<ImportCopyRequest>)

/** The most Pokémon one import takes, so a request cannot fill the database. */
const val MAX_IMPORT = 3000

/** The last Pokémon of the National Pokédex. */
const val MAX_POKEMON_ID = 1025

/** The most copies one request releases or moves: every slot of a hundred Boxes. */
const val MAX_COPIES = 3000

/** The longest nickname, in code points. */
const val MAX_NICKNAME = 20

/** Only for logged in users, who see, add and release their own captures. */
fun Route.captureRoutes(
    captures: CaptureRepository,
    sessions: SessionRepository,
    wallets: WalletRepository,
    signer: GuestWalletSigner,
    prices: PriceRepository,
) {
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

        // Every copy with its place: the team in its order and then the Boxes in theirs
        get("/copies") {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(captures.copyList(userId))
        }

        // Adds what a visitor caught before logging in or signing up, and answers with every copy like
        // the list does, plus which ones could not be stored
        post("/import") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ImportRequest>()
            if (request.copies.size > MAX_IMPORT) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("copies must be at most $MAX_IMPORT"))
                return@post
            }
            // The same copy sent twice is one copy
            val copies = request.copies.distinctBy { it.seal }.map { sent ->
                val sealed = signer.open(sent.seal)
                    ?: return@post call.respond(
                        HttpStatusCode.BadRequest,
                        ErrorResponse("seal is not a Pokémon signed by this server"),
                    )
                val nickname = cleanNickname(sent.nickname)
                if (nickname != null && !isValidNickname(nickname)) {
                    return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse(BAD_NICKNAME))
                }
                if (sent.teamSlot != null && sent.teamSlot !in 0 until TEAM_SIZE) {
                    return@post call.respond(
                        HttpStatusCode.BadRequest,
                        ErrorResponse("teamSlot must be between 0 and ${TEAM_SIZE - 1}"),
                    )
                }
                ImportedCopy(sent.seal, sealed, sent.isProtected, nickname, sent.teamSlot)
            }

            val leftOut = captures.importCopies(userId, copies)
            val list = captures.copyList(userId)
            call.respond(ImportResponse(list.copies, list.boxSize, list.boxes, leftOut.size, leftOut))
        }

        // Sets the whole team and answers with every copy like the list does; 404 when a copy is not the
        // user's and 409 when one joining works on the farm or is reserved, two would hold the same item or one
        // leaving does not fit, and then nothing changes
        put("/team") {
            val userId = call.requireUserId(sessions) ?: return@put
            val request = call.receive<TeamRequest>()
            val copyIds = request.copyIds
            if (copyIds.size > TEAM_SIZE || copyIds.any { it <= 0 } || copyIds.toSet().size != copyIds.size) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("copyIds must be at most $TEAM_SIZE different positive integers"),
                )
                return@put
            }
            val to = request.to
            if (to != null && (to.box !in 1..BOXES || to.slot !in 0 until BOX_SIZE)) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("box must be between 1 and $BOXES and slot between 0 and ${BOX_SIZE - 1}"),
                )
                return@put
            }

            when (captures.setTeam(userId, copyIds, to?.let { BoxPosition(it.box, it.slot) })) {
                TeamResult.CHANGED -> call.respond(captures.copyList(userId))
                TeamResult.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                TeamResult.WORKING -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_TEAM))
                TeamResult.RESERVED -> call.respondReserved()
                TeamResult.ITEM_REPEATED -> call.respondItemRepeated()
                TeamResult.NO_ROOM -> call.respond(HttpStatusCode.Conflict, ErrorResponse(NO_ROOM_FOR_TEAM))
            }
        }

        // Gives a copy a nickname or takes it off, and answers with that copy; 404 when it is not the user's
        put("/copies/{copyId}/nickname") {
            val userId = call.requireUserId(sessions) ?: return@put
            val copyId = call.requireCopyId() ?: return@put
            val nickname = cleanNickname(call.receive<NicknameRequest>().nickname)
            if (nickname != null && !isValidNickname(nickname)) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(BAD_NICKNAME))
                return@put
            }

            val copy = captures.renameCopy(userId, copyId, nickname)
            if (copy == null) {
                call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
            } else {
                call.respond(copy.toResponse())
            }
        }

        // Gives a copy an item to hold, in place of the one it had, or takes it off, and answers with that
        // copy; 400 when there is no such item, 404 when the copy is not the user's and 409 when they do not
        // have the item, another one of the team holds the same or the copy is reserved. Nothing changes then.
        put("/copies/{copyId}/held-item") {
            val userId = call.requireUserId(sessions) ?: return@put
            val copyId = call.requireCopyId() ?: return@put
            val itemId = call.receive<HeldItemRequest>().itemId
            if (itemId != null && HeldItemCatalog.item(itemId) == null) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse("There is no such item to hold", "UNKNOWN_ITEM"),
                )
                return@put
            }

            when (val result = captures.holdItem(userId, copyId, itemId)) {
                is HoldResult.Changed -> call.respond(result.copy.toResponse())
                HoldResult.NotFound -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                HoldResult.Reserved -> call.respondReserved()
                HoldResult.NotOwned -> call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("You do not have that item", "ITEM_NOT_OWNED"),
                )
                HoldResult.Repeated -> call.respondItemRepeated()
            }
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
                SortResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(NO_SUCH_BOX))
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
                MoveResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(NO_SUCH_BOX))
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
                MoveManyResult.NO_SUCH_BOX -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(NO_SUCH_BOX))
                MoveManyResult.NO_ROOM -> call.respond(HttpStatusCode.Conflict, ErrorResponse("Those copies do not fit in that Box"))
                MoveManyResult.WORKING -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WORKING_MOVE))
            }
        }

        // Releases several copies at once and answers with every copy left like the list does; none is
        // released when one of them is not the user's (404), is protected, works or is reserved (409)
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
                ReleaseManyResult.RESERVED -> call.respondReserved()
            }
        }

        // Sets the points, moves, nature and ability of a copy and charges each change; 400 when the body
        // is not valid, 404 when the copy is not the user's, 409 when it is reserved and 402 without the money. Nothing changes then.
        post("/copies/{copyId}/training") {
            val userId = call.requireUserId(sessions) ?: return@post
            val copyId = call.requireCopyId() ?: return@post
            val request = call.receive<TrainingRequest>()
            val invalid = trainingError(request)
            if (invalid != null) {
                call.respond(HttpStatusCode.BadRequest, CodedErrorResponse(invalid, "INVALID_TRAINING"))
                return@post
            }
            val p = request.points
            val training = Training(
                StatBlock(p[0], p[1], p[2], p[3], p[4], p[5]),
                request.moves.filterNotNull(),
                request.nature,
                request.ability,
            )

            when (val result = captures.trainCopy(userId, copyId, training, prices.current())) {
                is TrainResult.Trained ->
                    call.respond(TrainingResponse(result.copy.toResponse(), result.balance.walletResponse()))
                TrainResult.NotFound ->
                    call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                TrainResult.Reserved -> call.respondReserved()
                TrainResult.InvalidMove -> call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse("A move is not one this Pokémon learns by its level", "INVALID_MOVE"),
                )
                TrainResult.InvalidAbility -> call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse("That ability is not one of this Pokémon", "INVALID_ABILITY"),
                )
                is TrainResult.NotEnoughMoney -> call.respond(
                    HttpStatusCode.PaymentRequired,
                    CodedErrorResponse("Not enough pokédollars: ${result.missing} missing", "NOT_ENOUGH_MONEY"),
                )
            }
        }

        // Protects a copy from being released, or takes the protection off, and answers with every copy; 409
        // when it is reserved
        put("/copies/{copyId}/protected") {
            val userId = call.requireUserId(sessions) ?: return@put
            val copyId = call.requireCopyId() ?: return@put
            val request = call.receive<ProtectRequest>()

            when (captures.protectCopy(userId, copyId, request.isProtected)) {
                ProtectResult.DONE -> call.respond(captures.copyList(userId))
                ProtectResult.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                ProtectResult.RESERVED -> call.respondReserved()
            }
        }

        // Releases that copy and answers with the ones of its species left; 404 when it is not the user's
        // and 409 when it is protected, works on the farm or is reserved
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
                ReleaseCopyResult.Reserved -> call.respondReserved()
            }
        }

    }
}

private suspend fun CaptureRepository.copyList(userId: Long) =
    CopyListResponse(findCopies(userId).map { it.toResponse() }, BOX_SIZE, BOXES)

/** Why a training body cannot be valid whatever the copy, or null. */
internal fun trainingError(request: TrainingRequest): String? {
    val moves = request.moves.filterNotNull()
    return when {
        request.points.size != 6 || request.points.any { it !in 0..MAX_POINTS_PER_STAT } ->
            "points must be 6 integers from 0 to $MAX_POINTS_PER_STAT"
        request.points.sum() > MAX_STAT_POINTS -> "points must add up to at most $MAX_STAT_POINTS"
        request.moves.size != 4 -> "moves must have 4 entries, each a move or null"
        moves.isEmpty() || moves.toSet().size != moves.size -> "moves must be at least one, with no repeats"
        Pokedex.natures.none { it.id == request.nature } -> "nature is not one of the 25 natures"
        else -> null
    }
}

private fun cleanNickname(nickname: String?) = nickname?.trim()?.ifEmpty { null }

/** Control characters are refused too: the database does not even take some of them. */
internal fun isValidNickname(nickname: String) =
    nickname.codePointCount(0, nickname.length) <= MAX_NICKNAME && nickname.none { it.isISOControl() }

private const val BAD_NICKNAME = "nickname must be at most $MAX_NICKNAME characters, none of them control ones"
private const val WORKING_TEAM = "A Pokémon working on the farm cannot join the team"
private const val NO_ROOM_FOR_TEAM = "There is no room in the Boxes for the Pokémon leaving the team"
private const val NO_SUCH_BOX = "That Box does not exist"
private const val PROTECTED_COPY = "A protected copy cannot be released"
private const val WORKING_RELEASE = "A Pokémon working on the farm cannot be released"
private const val WORKING_MOVE = "A Pokémon working on the farm cannot be moved"

/** A copy that waits for the answer of a friend, or fights one, cannot be used. */
private suspend fun RoutingCall.respondReserved() = respond(
    HttpStatusCode.Conflict,
    CodedErrorResponse("That Pokémon waits for the answer of a friend or fights one", "COPY_RESERVED"),
)

private suspend fun RoutingCall.respondItemRepeated() = respond(
    HttpStatusCode.Conflict,
    CodedErrorResponse("Two Pokémon of the team cannot hold the same item", "ITEM_REPEATED"),
)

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
