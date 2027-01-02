package dev.pokegame.shinyshop

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class ShinyUpgradeResponse(val id: String, val group: String, val price: Int, val available: Boolean)

/** The whole shop, the ids of the upgrades the user has and their tokens. */
@Serializable
data class ShinyShopResponse(val upgrades: List<ShinyUpgradeResponse>, val owned: List<String>, val shinyTokens: Int)

@Serializable
data class ShinyPurchaseResponse(val owned: List<String>, val wallet: WalletResponse)

fun Route.shinyShopRoutes(shop: ShinyShopRepository, catalog: ShinyCatalog, sessions: SessionRepository) {
    route("/api/shiny-shop") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val (owned, money) = shop.account(userId)
            val upgrades = catalog.upgrades.map { ShinyUpgradeResponse(it.id, it.group, it.price, it.available) }
            call.respond(ShinyShopResponse(upgrades, owned.sorted(), money.shinyTokens))
        }
        post("/{id}/buy") {
            val userId = call.requireUserId(sessions) ?: return@post
            val upgrade = catalog.find(call.parameters["id"].orEmpty())
                ?: return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("upgrade not found"))
            when (val outcome = shop.buy(userId, upgrade)) {
                is BuyOutcome.Bought ->
                    call.respond(ShinyPurchaseResponse(outcome.owned.sorted(), outcome.wallet.toResponse()))
                BuyOutcome.NotAvailable -> call.conflict("the upgrade is not available", "NOT_AVAILABLE")
                BuyOutcome.AlreadyOwned -> call.conflict("the upgrade is already yours", "ALREADY_OWNED")
                BuyOutcome.NotEnoughTokens -> call.conflict("not enough shiny tokens", "NOT_ENOUGH_TOKENS")
            }
        }
    }
}

private suspend fun ApplicationCall.conflict(message: String, code: String) =
    respond(HttpStatusCode.Conflict, CodedErrorResponse(message, code))
