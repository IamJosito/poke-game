package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.HallOfFameResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.notices.PlayerActivity
import dev.pokegame.notices.tabName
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
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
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

/** A friend in the list of the user, with the group they are in: null for «General». */
@Serializable
data class ListedFriendResponse(
    val id: Long,
    val username: String,
    val trainerSprite: String?,
    val online: Boolean,
    val level: Int,
    val groupId: Long?,
    /** One of [PlayerActivity]; null when they are offline or in any other screen */
    val activity: String?,
    /** ISO 8601 instant; null while they are online, when they hide it and when it is not known */
    val lastSeen: String?,
)

/** What the tab of the player shows: one of [PlayerActivity], or null for any other screen. */
@Serializable
data class ActivityRequest(val activity: String?)

/** [limit] is how many friends anyone can have. The [groups] come in order, without «General». */
@Serializable
data class FriendsResponse(
    val friends: List<ListedFriendResponse>,
    val limit: Int,
    val groups: List<FriendGroupResponse>,
)

/** Who was asked, or the new friend when they had asked first: one of the two is null. */
@Serializable
data class AddFriendResponse(val requested: String?, val friend: FriendResponse?)

@Serializable
data class FriendRequestResponse(val id: Long, val from: FriendResponse, val createdAt: String)

/** What waits for an answer. [count] is how many the user has to give, for the badge: not the [sent] ones. */
@Serializable
data class InboxResponse(
    val count: Int,
    val friendRequests: List<FriendRequestResponse>,
    val trades: List<TradeOfferResponse>,
    val gifts: List<GiftOfferResponse>,
    val sent: List<SentOfferResponse>,
    val challenges: List<ChallengeResponse>,
)

/** What the trainer card shows: never the email, the money nor what only its owner sets, like the language. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class FriendCardResponse(
    val id: Long,
    val username: String,
    val createdAt: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    /** How many species they have */
    val caught: Int,
    /** The species caught most recently, the latest first, six at most */
    val team: List<Int>,
    /** The numbers of the gym medals they have won, from 1 */
    val medals: List<Int>,
    val reputation: ReputationResponse,
    /** Not there until they beat the Champion */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hallOfFame: HallOfFameResponse? = null,
    /** The same two of the hard mode */
    val hardMedals: List<Int>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hardHallOfFame: HallOfFameResponse? = null,
)

internal fun Friend.toResponse(hub: NoticeHub) = FriendResponse(id, username, trainerSprite, hub.isOnline(id), level)

private const val ALREADY_FRIENDS = "ALREADY_FRIENDS"
private const val FRIEND_LIMIT = "FRIEND_LIMIT"
private const val OTHER_FRIEND_LIMIT = "OTHER_FRIEND_LIMIT"

/**
 * The friends of the user logged in, what they have to answer and the trainer card of each friend.
 * [hub] knows who is online and tells the browsers of the other side when something changes.
 */
fun Route.friendRoutes(
    friends: FriendRepository,
    groups: FriendGroupRepository,
    offers: OfferRepository,
    sessions: SessionRepository,
    hub: NoticeHub,
    live: LiveTrades,
    battles: LiveBattles,
    gyms: GymLeagues,
) {
    route("/api/friends") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val list = friends.friends(userId)
            val groupOf = groups.groupOfFriends(userId)
            val all = groups.groups(userId).map { it.toResponse() }
            val ids = all.map { it.id }.toSet()
            val lastSeen = friends.lastSeen(userId)
            call.respond(
                FriendsResponse(
                    list.map {
                        // A group deleted between the two questions leaves nobody in it
                        val groupId = groupOf[it.id]?.takeIf(ids::contains)
                        val online = hub.isOnline(it.id)
                        ListedFriendResponse(
                            it.id,
                            it.username,
                            it.trainerSprite,
                            online,
                            it.level,
                            groupId,
                            hub.activityOf(it.id)?.id,
                            if (online) null else lastSeen[it.id]?.toString(),
                        )
                    },
                    MAX_FRIENDS,
                    all,
                ),
            )
        }

        put("/activity") {
            val userId = call.requireUserId(sessions) ?: return@put
            val id = call.receive<ActivityRequest>().activity
            val activity = id?.let(PlayerActivity::of)
            if (id != null && activity == null) {
                val known = PlayerActivity.entries.joinToString { it.id }
                return@put call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("activity must be null or one of $known"),
                )
            }
            hub.setActivity(userId, call.tabName(), activity)
            call.respond(HttpStatusCode.NoContent)
        }

        get("/inbox") {
            val userId = call.requireUserId(sessions) ?: return@get
            val requests = friends.requests(userId).map {
                FriendRequestResponse(it.id, it.from.toResponse(hub), it.createdAt.toString())
            }
            val (received, sent) = offers.offers(userId)
            val challenges = battles.received(userId).map { it.toResponse(hub) }
            val (trades, gifts) = received.partition { it.kind == OfferKind.TRADE }
            call.respond(
                InboxResponse(
                    requests.size + received.size + challenges.size,
                    requests,
                    trades.map { it.toTrade(hub) },
                    gifts.map { it.toGift(hub) },
                    sent.map { it.toSent(hub) },
                    challenges,
                ),
            )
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
                    call.respond(HttpStatusCode.Created, AddFriendResponse(null, result.friend.toResponse(hub)))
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
                    call.respond(result.friend.toResponse(hub))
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
            live.friendshipEnded(userId, friendId)
            battles.friendshipEnded(userId, friendId)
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
                    card.caught,
                    card.team,
                    gyms[GymDifficulty.NORMAL].medals(card.beatenLeaders).sorted(),
                    card.reputation.toResponse(),
                    card.hallOfFame,
                    gyms[GymDifficulty.HARD].medals(card.beatenHardLeaders).sorted(),
                    card.hardHallOfFame,
                ),
            )
        }
    }
}

internal fun ApplicationCall.pathId(): Long? = parameters["id"]?.toLongOrNull()

private suspend fun ApplicationCall.respondNoRequest() =
    respond(HttpStatusCode.NotFound, ErrorResponse("request not found"))

internal suspend fun ApplicationCall.respondNotFriends() =
    respond(HttpStatusCode.NotFound, ErrorResponse("friend not found"))

private suspend fun ApplicationCall.respondFull(who: FullSide) = respond(
    HttpStatusCode.Conflict,
    when (who) {
        FullSide.SELF -> CodedErrorResponse("you have $MAX_FRIENDS friends already", FRIEND_LIMIT)
        FullSide.OTHER -> CodedErrorResponse("the other user has $MAX_FRIENDS friends already", OTHER_FRIEND_LIMIT)
    },
)
