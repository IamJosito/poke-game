package dev.pokegame.items

import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.serialization.Serializable

@Serializable
data class HeldItemResponse(val id: String, val quantity: Int, val copyIds: List<Long>)

@Serializable
data class HeldItemListResponse(val items: List<HeldItemResponse>)

/** The items to hold of a logged in user. A copy gets one at `/api/captures/copies/{copyId}/held-item`. */
fun Route.heldItemRoutes(items: HeldItemRepository, sessions: SessionRepository) {
    get("/api/held-items") {
        val userId = call.requireUserId(sessions) ?: return@get
        call.respond(HeldItemListResponse(items.owned(userId).map { HeldItemResponse(it.id, it.quantity, it.copyIds) }))
    }
}
