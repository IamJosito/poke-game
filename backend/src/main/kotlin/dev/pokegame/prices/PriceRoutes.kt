package dev.pokegame.prices

import kotlinx.serialization.EncodeDefault
import dev.pokegame.sessions.sessionToken
import dev.pokegame.CodedErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireAdmin
import dev.pokegame.wallet.Limits
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import java.time.Clock

@Serializable
data class ChangedPrice(val kind: PriceKind, val id: String, val price: Long)

/**
 * The changed prices and, for a user with the upgrades of the shiny token shop that make them cheaper, what they pay
 * of each price of the shop and of the training zone, in percent.
 */
@Serializable
data class PricesResponse(
    val prices: List<ChangedPrice>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val shopPercent: Int = 100,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val trainingPercent: Int = 100,
)

/** An item with what it costs now and what it is sold back for; null when it is not. */
@Serializable
data class ItemPrice(val kind: PriceKind, val id: String, val buy: Long?, val sell: Long?)

@Serializable
data class AdminPricesResponse(val items: List<ItemPrice>)

@Serializable
data class PriceRequest(val priceType: String, val price: Long)

private fun PriceList.itemPrice(key: PriceKey) = ItemPrice(key.kind, key.id, buy(key), sell(key))

/** The buy prices changed, for anyone, and every price for a confirmed ADMIN to change. */
fun Route.priceRoutes(prices: PriceRepository, sessions: SessionRepository, clock: Clock) {
    get("/api/prices") {
        val changed = prices.current().changedBuys().map { (key, price) -> ChangedPrice(key.kind, key.id, price) }
        val userId = call.sessionToken()?.let { sessions.findUserId(it) }
        val (shopPercent, trainingPercent) = userId?.let { prices.percentsOf(it) } ?: (100 to 100)
        call.respond(PricesResponse(changed, shopPercent, trainingPercent))
    }

    route("/api/admin/prices") {
        get {
            call.requireAdmin(sessions, clock) ?: return@get
            val list = prices.current()
            call.respond(AdminPricesResponse(PriceCatalog.BASE_PRICES.keys.map { list.itemPrice(it) }))
        }

        put("/{kind}/{id}") {
            val admin = call.requireAdmin(sessions, clock) ?: return@put
            val request = call.receive<PriceRequest>()
            val key = PriceKind.of(call.parameters["kind"].orEmpty())
                ?.let { PriceKey(it, call.parameters["id"].orEmpty()) }
                ?.takeIf { it in PriceCatalog.BASE_PRICES }
                ?: return@put call.respond(
                    HttpStatusCode.NotFound,
                    CodedErrorResponse("item not found", "ITEM_NOT_FOUND"),
                )
            val type = PriceType.of(request.priceType)
            // Something free to buy would not be for sale; selling for nothing is allowed
            val min = if (type == PriceType.BUY) 1L else 0L
            if (type == null || request.price !in min..Limits.MAX_POKEDOLLARS) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse(
                        "priceType must be buy (1 to ${Limits.MAX_POKEDOLLARS}) " +
                            "or sell (0 to ${Limits.MAX_POKEDOLLARS})",
                        "INVALID_PRICE",
                    ),
                )
                return@put
            }
            if (type == PriceType.BUY && PriceCatalog.BASE_PRICES[key] == null) {
                call.respond(HttpStatusCode.BadRequest, CodedErrorResponse("that item is not sold", "NOT_SOLD"))
                return@put
            }
            call.respond(prices.set(admin.userId, key, type, request.price).itemPrice(key))
        }
    }
}
