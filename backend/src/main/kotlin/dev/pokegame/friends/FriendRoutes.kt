package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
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
data class FriendRequestBody(val username: String)

/** [online]: whether they have the app open in some browser. */
@Serializable
data class FriendResponse(
    val id: Long,
    val username: String,
    /** Null until they choose one */
    val trainerSprite: String?,
    val online: Boolean,
    /** Of their reputation */
    val level: Int,
)

/** [limit] is how many friends anyone can have. */
@Serializable
data class FriendsResponse(val friends: List<FriendResponse>, val limit: Int)

/** Who was asked, or the new friend when they had asked first: one of the two is null. */
@Serializable
data class AddFriendResponse(val requested: String?, val friend: FriendResponse?)

@Serializable
data class FriendRequestResponse(val id: Long, val from: FriendResponse, val createdAt: String)

/** What waits for an answer. [count] is the total, for the badge. */
@Serializable
data class InboxResponse(val count: Int, val friendRequests: List<FriendRequestResponse>)

/** What the trainer card shows: never the email nor what only its owner sets, like the language. */
@Serializable
data class FriendCardResponse(
    val id: Long,
    val username: String,
    val createdAt: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    val pokedollars: Long,
    /** How many species they have */
    val caught: Int,
    /** The species caught most recently, the latest first, six at most */
    val team: List<Int>,
    val reputation: ReputationResponse,
)

private const val ALREADY_FRIENDS = "ALREADY_FRIENDS"
private const val FRIEND_LIMIT = "FRIEND_LIMIT"
private const val OTHER_FRIEND_LIMIT = "OTHER_FRIEND_LIMIT"

/**
 * The friends of the user logged in, the requests they received and the trainer card of each friend.
 * [hub] knows who is online and tells the browsers of the other side when something changes.
 */
fun Route.friendRoutes(friends: FriendRepository, sessions: SessionRepository, hub: NoticeHub) {
    fun Friend.toResponse() = FriendResponse(id, username, trainerSprite, hub.isOnline(id), level)

    route("/api/friends") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(FriendsResponse(friends.friends(userId).map { it.toResponse() }, MAX_FRIENDS))
        }

        get("/inbox") {
            val userId = call.requireUserId(sessions) ?: return@get
            val requests = friends.requests(userId).map {
                FriendRequestResponse(it.id, it.from.toResponse(), it.createdAt.toString())
            }
            call.respond(InboxResponse(requests.size, requests))
        }

        post("/requests") {
            val userId = call.requireUserId(sessions) ?: return@post
            when (val result = friends.add(userId, call.receive<FriendRequestBody>().username.trim())) {
                is AddFriendResult.Requested -> {
                    // Asking again says the same, but does not bother them again
                    if (result.isNew) hub.friendsChanged(result.receiver.id)
                    call.respond(HttpStatusCode.Created, AddFriendResponse(result.receiver.username, null))
                }

                is AddFriendResult.Befriended -> {
                    hub.friendsChanged(userId, result.friend.id)
                    call.respond(HttpStatusCode.Created, AddFriendResponse(null, result.friend.toResponse()))
                }

                AddFriendResult.NotFound -> call.respond(HttpStatusCode.NotFound, ErrorResponse("user not found"))

                AddFriendResult.AlreadyFriends ->
                    call.respond(HttpStatusCode.Conflict, CodedErrorResponse("already friends", ALREADY_FRIENDS))

                is AddFriendResult.Full -> call.respondFull(result.who)
            }
        }

        post("/requests/{id}/accept") {
            val userId = call.requireUserId(sessions) ?: return@post
            val result = call.pathId()?.let { friends.accept(userId, it) } ?: AcceptResult.NotFound
            when (result) {
                is AcceptResult.Accepted -> {
                    hub.friendsChanged(userId, result.friend.id)
                    call.respond(result.friend.toResponse())
                }

                AcceptResult.NotFound -> call.respondNoRequest()
                is AcceptResult.Full -> call.respondFull(result.who)
            }
        }

        post("/requests/{id}/reject") {
            val userId = call.requireUserId(sessions) ?: return@post
            val rejected = call.pathId()?.let { friends.reject(userId, it) } ?: false
            if (!rejected) return@post call.respondNoRequest()
            // Only the other browsers of the same user: who sent it is not told
            hub.friendsChanged(userId)
            call.respond(HttpStatusCode.NoContent)
        }

        delete("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val friendId = call.pathId()
            if (friendId == null || !friends.remove(userId, friendId)) return@delete call.respondNotFriends()
            hub.friendsChanged(userId, friendId)
            call.respond(HttpStatusCode.NoContent)
        }

        get("/{id}/card") {
            val userId = call.requireUserId(sessions) ?: return@get
            val card = call.pathId()?.let { friends.card(userId, it) } ?: return@get call.respondNotFriends()
            call.respond(
                FriendCardResponse(
                    card.id,
                    card.username,
                    card.createdAt.toString(),
                    card.trainerSprite,
                    card.cardStyle,
                    card.pokedollars,
                    card.caught,
                    card.team,
                    card.reputation.toResponse(),
                ),
            )
        }
    }
}

private fun ApplicationCall.pathId(): Long? = parameters["id"]?.toLongOrNull()

private suspend fun ApplicationCall.respondNoRequest() =
    respond(HttpStatusCode.NotFound, ErrorResponse("request not found"))

private suspend fun ApplicationCall.respondNotFriends() =
    respond(HttpStatusCode.NotFound, ErrorResponse("friend not found"))

private suspend fun ApplicationCall.respondFull(who: FullSide) = respond(
    HttpStatusCode.Conflict,
    when (who) {
        FullSide.SELF -> CodedErrorResponse("you have $MAX_FRIENDS friends already", FRIEND_LIMIT)
        FullSide.OTHER -> CodedErrorResponse("the other user has $MAX_FRIENDS friends already", OTHER_FRIEND_LIMIT)
    },
)
