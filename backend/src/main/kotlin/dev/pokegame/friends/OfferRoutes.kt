package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.respondLast
import dev.pokegame.captures.toResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** [copyId] is the copy offered and [pokemonId] the species asked for. */
@Serializable
data class TradeRequest(val copyId: Long, val pokemonId: Int)

/** The copy given as a gift, or sent back to accept a trade. */
@Serializable
data class SendCopyRequest(val copyId: Long)

/** What a friend sees of a copy offered to them. */
@Serializable
data class OfferedPokemonResponse(val pokemonId: Int, val shiny: Boolean, val level: Int)

@Serializable
data class TradeOfferResponse(
    val id: Long,
    val from: FriendResponse,
    val pokemon: OfferedPokemonResponse,
    val wantedPokemonId: Int,
    val createdAt: String,
)

@Serializable
data class GiftOfferResponse(
    val id: Long,
    val from: FriendResponse,
    val pokemon: OfferedPokemonResponse,
    val createdAt: String,
)

/** A trade, or a gift when [wantedPokemonId] is null, that [to] has not answered. */
@Serializable
data class SentOfferResponse(
    val id: Long,
    val to: FriendResponse,
    val pokemon: OfferedPokemonResponse,
    val wantedPokemonId: Int?,
    val createdAt: String,
)

/** The copy received. [evolvedFrom] is what it was before the trade, or null when it did not evolve. */
@Serializable
data class ReceivedResponse(val copy: CopyResponse, val evolvedFrom: Int?)

private const val COPY_NOT_AVAILABLE = "COPY_NOT_AVAILABLE"
private const val BOXES_FULL = "BOXES_FULL"

private fun PokemonCopy.toOffered() = OfferedPokemonResponse(pokemonId, shiny, level)

internal fun FriendOffer.toTrade(hub: NoticeHub) = TradeOfferResponse(
    id,
    friend.toResponse(hub),
    copy.toOffered(),
    checkNotNull(wantedPokemonId),
    createdAt.toString(),
)

internal fun FriendOffer.toGift(hub: NoticeHub) =
    GiftOfferResponse(id, friend.toResponse(hub), copy.toOffered(), createdAt.toString())

internal fun FriendOffer.toSent(hub: NoticeHub) =
    SentOfferResponse(id, friend.toResponse(hub), copy.toOffered(), wantedPokemonId, createdAt.toString())

/**
 * The trades and gifts between friends: sending them, answering them and taking them back. [hub]
 * tells the browsers of both, and who sent it finds a notice with the answer.
 */
fun Route.offerRoutes(offers: OfferRepository, sessions: SessionRepository, hub: NoticeHub) {
    suspend fun ApplicationCall.send(userId: Long, copyId: Long, wantedPokemonId: Int?) {
        val friendId = pathId()
        val result = if (friendId == null || friendId == userId) {
            SendResult.NotFriends
        } else {
            offers.send(userId, friendId, copyId, wantedPokemonId)
        }
        when (result) {
            is SendResult.Sent -> {
                hub.friendsChanged(userId, result.offer.friend.id)
                respond(HttpStatusCode.Created, result.offer.toSent(hub))
            }

            SendResult.NotFriends -> respondNotFriends()
            SendResult.CopyNotAvailable -> respondNotAvailable()
            SendResult.LastPokemon -> respondLast()
        }
    }

    suspend fun ApplicationCall.respondAccepted(userId: Long, result: AcceptOfferResult) = when (result) {
        is AcceptOfferResult.Accepted -> {
            hub.friendsChanged(userId, result.senderId)
            hub.notify(result.senderId)
            respond(ReceivedResponse(result.copy.toResponse(), result.evolvedFrom))
        }

        AcceptOfferResult.NotFound -> respondNoOffer()
        AcceptOfferResult.CopyNotAvailable -> respondNotAvailable()
        AcceptOfferResult.LastPokemon -> respondLast()
        AcceptOfferResult.BoxesFull ->
            respond(HttpStatusCode.Conflict, CodedErrorResponse("there is no room in the Boxes", BOXES_FULL))
    }

    fun Route.answers(kind: OfferKind) {
        post("/{id}/reject") {
            val userId = call.requireUserId(sessions) ?: return@post
            val senderId = call.pathId()?.let { offers.reject(userId, it, kind) } ?: return@post call.respondNoOffer()
            hub.friendsChanged(userId, senderId)
            hub.notify(senderId)
            call.respond(HttpStatusCode.NoContent)
        }

        delete("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val receiverId = call.pathId()?.let { offers.cancel(userId, it, kind) } ?: return@delete call.respondNoOffer()
            hub.friendsChanged(userId, receiverId)
            call.respond(HttpStatusCode.NoContent)
        }
    }

    route("/api/friends") {
        post("/{id}/trades") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<TradeRequest>()
            if (Pokedex.species.none { it.id == request.pokemonId }) {
                return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("there is no such Pokémon"))
            }
            call.send(userId, request.copyId, request.pokemonId)
        }

        post("/{id}/gifts") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.send(userId, call.receive<SendCopyRequest>().copyId, null)
        }

        route("/trades") {
            post("/{id}/accept") {
                val userId = call.requireUserId(sessions) ?: return@post
                val copyId = call.receive<SendCopyRequest>().copyId
                val result = call.pathId()?.let { offers.acceptTrade(userId, it, copyId) }
                call.respondAccepted(userId, result ?: AcceptOfferResult.NotFound)
            }
            answers(OfferKind.TRADE)
        }

        route("/gifts") {
            post("/{id}/accept") {
                val userId = call.requireUserId(sessions) ?: return@post
                val result = call.pathId()?.let { offers.acceptGift(userId, it) }
                call.respondAccepted(userId, result ?: AcceptOfferResult.NotFound)
            }
            answers(OfferKind.GIFT)
        }
    }
}

private suspend fun ApplicationCall.respondNoOffer() =
    respond(HttpStatusCode.NotFound, ErrorResponse("offer not found"))

private suspend fun ApplicationCall.respondNotAvailable() = respond(
    HttpStatusCode.Conflict,
    CodedErrorResponse("that Pokémon cannot be sent", COPY_NOT_AVAILABLE),
)
