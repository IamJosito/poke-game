package dev.pokegame.items

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class HeldItemResponse(val id: String, val quantity: Int, val copyIds: List<Long>)

@Serializable
data class HeldItemListResponse(val items: List<HeldItemResponse>)

@Serializable
data class GlobalItemResponse(val id: GlobalItem, val owned: Boolean, val enabled: Boolean)

@Serializable
data class GlobalItemListResponse(val items: List<GlobalItemResponse>)

@Serializable
data class GlobalItemRequest(val enabled: Boolean)

private fun List<GlobalItemState>.toResponse() =
    GlobalItemListResponse(map { GlobalItemResponse(it.item, it.owned, it.enabled) })

/** The three global items of a logged in user, and enabling one: 404 for any other and 409 without it */
fun Route.globalItemRoutes(items: HeldItemRepository, sessions: SessionRepository) {
    route("/api/global-items") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(items.globals(userId).toResponse())
        }

        put("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val item = GlobalItem.of(call.parameters["id"])
                ?: return@put call.respond(HttpStatusCode.NotFound, ErrorResponse("there is no such global item"))
            val enabled = call.receive<GlobalItemRequest>().enabled
            val changed = items.enable(userId, item, enabled)
                ?: return@put call.respond(HttpStatusCode.Conflict, ErrorResponse("that item is not yours"))
            call.respond(changed.toResponse())
        }
    }
}

/** The items to hold of a logged in user. A copy gets one at `/api/captures/copies/{copyId}/held-item`. */
fun Route.heldItemRoutes(items: HeldItemRepository, sessions: SessionRepository) {
    get("/api/held-items") {
        val userId = call.requireUserId(sessions) ?: return@get
        call.respond(HeldItemListResponse(items.owned(userId).map { HeldItemResponse(it.id, it.quantity, it.copyIds) }))
    }
}
