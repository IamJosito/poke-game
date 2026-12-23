package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** [teamId] is the saved team to fight with, only in an even battle. */
@Serializable
data class ChallengeBody(val mode: FriendBattleMode, val teamId: Long? = null)

@Serializable
data class AcceptChallengeBody(val teamId: Long? = null)

@Serializable
data class ChallengeSentResponse(val id: String)

/** A challenge to answer. [noticeMs] is how long its notice still is on screen; 0 when only the request is left. */
@Serializable
data class ChallengeResponse(
    val id: String,
    val from: FriendResponse,
    val mode: FriendBattleMode,
    val createdAt: String,
    val noticeMs: Long,
)

@Serializable
data class ChallengeAnswerResponse(val id: String, val friend: FriendResponse, val accepted: Boolean)

internal fun ReceivedChallenge.toResponse(hub: NoticeHub) =
    ChallengeResponse(id, from.toResponse(hub), mode, createdAt.toString(), notice.inWholeMilliseconds)

internal fun ChallengeAnswer.toResponse(hub: NoticeHub) = ChallengeAnswerResponse(id, friend.toResponse(hub), accepted)

/** The challenges between friends. The battle itself goes over the live connection. */
fun Route.challengeRoutes(battles: LiveBattles, sessions: SessionRepository) {
    route("/api/friends") {
        post("/{id}/challenges") {
            val userId = call.requireUserId(sessions) ?: return@post
            val body = runCatching { call.receive<ChallengeBody>() }.getOrNull()
                ?: return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("mode must be normal or even"))
            val result = call.pathId()?.takeIf { it != userId }?.let { battles.challenge(userId, it, body.mode, body.teamId) }
            when (result) {
                is ChallengeResult.Challenged -> call.respond(HttpStatusCode.Created, ChallengeSentResponse(result.id))
                null, ChallengeResult.NotFriends -> call.respondNotFriends()
                ChallengeResult.Offline -> call.respondConflict("they are offline", "FRIEND_OFFLINE")
                is ChallengeResult.Busy -> call.respondBusy(result.self)
                ChallengeResult.NoTeam -> call.respondNoTeam(self = true)
            }
        }

        post("/challenges/{id}/accept") {
            val userId = call.requireUserId(sessions) ?: return@post
            val body = runCatching { call.receive<AcceptChallengeBody>() }.getOrDefault(AcceptChallengeBody())
            when (val result = battles.accept(userId, call.parameters["id"].orEmpty(), body.teamId)) {
                is AcceptChallengeResult.Accepted -> call.respond(LiveRoomResponse(result.room))
                AcceptChallengeResult.NotFound -> call.respondNoChallenge()
                is AcceptChallengeResult.Busy -> call.respondBusy(result.self)
                is AcceptChallengeResult.NoTeam -> call.respondNoTeam(result.self)
            }
        }

        post("/challenges/{id}/reject") {
            val userId = call.requireUserId(sessions) ?: return@post
            if (!battles.reject(userId, call.parameters["id"].orEmpty())) return@post call.respondNoChallenge()
            call.respond(HttpStatusCode.NoContent)
        }
    }
}

private suspend fun ApplicationCall.respondNoChallenge() =
    respond(HttpStatusCode.NotFound, ErrorResponse("challenge not found"))

private suspend fun ApplicationCall.respondConflict(error: String, code: String) =
    respond(HttpStatusCode.Conflict, CodedErrorResponse(error, code))

private suspend fun ApplicationCall.respondBusy(self: Boolean) = if (self) {
    respondConflict("you are in a trade or a battle", "BUSY")
} else {
    respondConflict("they are in a trade or a battle", "FRIEND_BUSY")
}

private suspend fun ApplicationCall.respondNoTeam(self: Boolean) = if (self) {
    respondConflict("you have no team for that battle", "NO_TEAM")
} else {
    respondConflict("they have no team for that battle", "FRIEND_NO_TEAM")
}
