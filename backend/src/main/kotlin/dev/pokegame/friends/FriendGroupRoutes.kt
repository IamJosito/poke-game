package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.notices.NoticeHub
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class FriendGroupRequest(val name: String)

@Serializable
data class FriendGroupResponse(val id: Long, val name: String)

/** [groupId] is null for «General». */
@Serializable
data class MoveFriendRequest(val groupId: Long?)

internal fun FriendGroup.toResponse() = FriendGroupResponse(id, name)

/** The groups of the friends panel. [hub] tells the other browsers of the same user, and nobody else. */
fun Route.friendGroupRoutes(groups: FriendGroupRepository, sessions: SessionRepository, hub: NoticeHub) {
    route("/api/friends") {
        post("/groups") {
            val userId = call.requireUserId(sessions) ?: return@post
            val name = call.receiveName() ?: return@post
            val result = groups.create(userId, name)
            if (result is SaveGroupResult.Saved) hub.friendsChanged(userId)
            call.respondSaved(result, HttpStatusCode.Created)
        }

        patch("/groups/{id}") {
            val userId = call.requireUserId(sessions) ?: return@patch
            val name = call.receiveName() ?: return@patch
            val result = call.pathId()?.let { groups.rename(userId, it, name) } ?: SaveGroupResult.NotFound
            if (result is SaveGroupResult.Saved) hub.friendsChanged(userId)
            call.respondSaved(result, HttpStatusCode.OK)
        }

        delete("/groups/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val deleted = call.pathId()?.let { groups.delete(userId, it) } ?: false
            if (!deleted) return@delete call.respondNoGroup()
            hub.friendsChanged(userId)
            call.respond(HttpStatusCode.NoContent)
        }

        put("/{id}/group") {
            val userId = call.requireUserId(sessions) ?: return@put
            val groupId = call.receive<MoveFriendRequest>().groupId
            when (call.pathId()?.let { groups.move(userId, it, groupId) } ?: MoveResult.NOT_FRIENDS) {
                MoveResult.MOVED -> {
                    hub.friendsChanged(userId)
                    call.respond(HttpStatusCode.NoContent)
                }

                MoveResult.NOT_FRIENDS -> call.respondNotFriends()
                MoveResult.NO_GROUP -> call.respondNoGroup()
            }
        }
    }
}

/** The name of the body without spaces around, or null after answering 400. */
private suspend fun ApplicationCall.receiveName(): String? {
    val name = receive<FriendGroupRequest>().name.trim()
    val error = when {
        name.isEmpty() -> CodedErrorResponse("the name cannot be empty", "GROUP_NAME_EMPTY")
        name.codePointCount(0, name.length) > MAX_GROUP_NAME ->
            CodedErrorResponse("the name cannot be longer than $MAX_GROUP_NAME characters", "GROUP_NAME_TOO_LONG")
        name.any { it.isISOControl() } ->
            CodedErrorResponse("the name cannot have control characters", "GROUP_NAME_INVALID")
        else -> return name
    }
    respond(HttpStatusCode.BadRequest, error)
    return null
}

private suspend fun ApplicationCall.respondSaved(result: SaveGroupResult, saved: HttpStatusCode) = when (result) {
    is SaveGroupResult.Saved -> respond(saved, result.group.toResponse())
    SaveGroupResult.NotFound -> respondNoGroup()
    SaveGroupResult.NameTaken ->
        respond(HttpStatusCode.Conflict, CodedErrorResponse("you have a group with that name", "GROUP_NAME_TAKEN"))
    SaveGroupResult.Full ->
        respond(HttpStatusCode.Conflict, CodedErrorResponse("you cannot make more groups", "GROUP_LIMIT"))
}

private suspend fun ApplicationCall.respondNoGroup() =
    respond(HttpStatusCode.NotFound, CodedErrorResponse("group not found", "GROUP_NOT_FOUND"))
