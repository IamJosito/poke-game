package dev.pokegame.shop

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.GuestWallet
import dev.pokegame.wallet.GuestWalletSigner
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import java.time.Clock
import java.time.LocalDate

@Serializable
data class ItemResponse(val id: String, val quantity: Int)

/**
 * The inventory in its sections, and the cosmetics bought apart. [starterPack] is how many balls
 * were given just now as the starter pack, so the app can say so once.
 */
@Serializable
data class InventoryResponse(
    val pokeballs: List<ItemResponse>,
    val berries: List<ItemResponse>,
    val cosmetics: List<String>,
    val starterPack: Int = 0,
)

@Serializable
data class ThrowRequest(val ball: String, val token: String? = null)

@Serializable
data class CheckoutRequest(val items: List<CartLine>, val token: String? = null)

@Serializable
data class GuestRequest(val token: String? = null)

/** [granted] is false when today's rescue balls are spent; then it is time for the arcade. */
@Serializable
data class RescueResponse(val granted: Boolean, val rescuesLeft: Int, val inventory: InventoryResponse)

@Serializable
data class CheckoutResponse(
    val charged: Long,
    val gifts: List<ItemResponse>,
    val wallet: WalletResponse,
    val inventory: InventoryResponse,
)

/** What a visitor has after the request, and the new signed token to keep it. */
@Serializable
data class GuestInventoryResponse(val wallet: WalletResponse, val inventory: InventoryResponse, val token: String)

@Serializable
data class GuestRescueResponse(
    val granted: Boolean,
    val rescuesLeft: Int,
    val wallet: WalletResponse,
    val inventory: InventoryResponse,
    val token: String,
)

@Serializable
data class GuestCheckoutResponse(
    val charged: Long,
    val gifts: List<ItemResponse>,
    val wallet: WalletResponse,
    val inventory: InventoryResponse,
    val token: String,
)

private val ballPattern = Regex("[a-z0-9-]{1,32}")

private const val INVALID_TOKEN = "token is not a wallet signed by this server"

fun inventoryResponse(items: Map<String, Int>, cosmetics: Set<String>, starterPack: Int = 0) = InventoryResponse(
    items.filter { (id, quantity) -> isBall(id) && quantity > 0 }.toSortedMap().map { (id, quantity) -> ItemResponse(id, quantity) },
    emptyList(),
    cosmetics.sorted(),
    starterPack,
)

private fun Map<String, Int>.toItems() = map { (id, quantity) -> ItemResponse(id, quantity) }

/**
 * The inventory and the shop, for users and for visitors. The browser says what it wants; the
 * server checks it can be done and works out every price and quantity.
 */
fun Route.shopRoutes(
    inventories: InventoryRepository,
    sessions: SessionRepository,
    signer: GuestWalletSigner,
    clock: Clock = Clock.systemUTC(),
) {
    route("/api/inventory") {
        // The first time, the starter pack comes with it
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val inventory = inventories.inventory(userId)
            call.respond(inventoryResponse(inventory.items, inventory.cosmetics, inventory.starterGiven))
        }

        // A ball was thrown in the story mode; 409 when there is none of it
        post("/throws") {
            val userId = call.requireUserId(sessions) ?: return@post
            val ball = call.requireBall() ?: return@post
            val items = inventories.throwBall(userId, ball)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NO_BALL))
            call.respond(inventoryResponse(items, inventories.cosmetics(userId)))
        }

        // One basic ball when there is none left, a few times a day; 409 while there are balls
        post("/rescue") {
            val userId = call.requireUserId(sessions) ?: return@post
            val result = inventories.rescue(userId, LocalDate.now(clock))
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(STILL_BALLS))
            call.respond(
                RescueResponse(result.granted, result.left, inventoryResponse(result.items, inventories.cosmetics(userId))),
            )
        }
    }

    // Buys the whole cart or nothing: 400 for a cart that makes no sense, 409 for a cosmetic
    // already bought, 402 when the money is not enough
    post("/api/shop/checkout") {
        val userId = call.requireUserId(sessions) ?: return@post
        val request = call.receive<CheckoutRequest>()
        val (result, balance, inventory) = inventories.checkout(userId, request.items)
        if (result is CheckoutResult.Bought) {
            call.respond(
                CheckoutResponse(
                    result.charged,
                    result.gifts.toItems(),
                    balance.toResponse(),
                    inventoryResponse(inventory.items, inventory.cosmetics),
                ),
            )
        } else {
            call.respondRejected(result)
        }
    }

    // Visitors keep everything in their signed wallet
    route("/api/guest-wallet") {
        post("/inventory") {
            val wallet = call.readGuest(call.receive<GuestRequest>().token, signer) ?: return@post
            val starter = if (wallet.starterGiven) 0 else ShopConfig.STARTER_BALLS
            val next = if (starter > 0) wallet.withItems(mapOf(ShopConfig.BASIC_BALL to starter), starterGiven = true) else wallet
            call.respond(GuestInventoryResponse(next.money.toResponse(), next.inventory(starter), signer.sign(next)))
        }

        post("/throws") {
            val request = call.receive<ThrowRequest>()
            val wallet = call.readGuest(request.token, signer) ?: return@post
            val ball = call.requireBall(request) ?: return@post
            val items = Shop.throwBall(wallet.items, ball)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NO_BALL))
            val next = wallet.copy(items = items)
            call.respond(GuestInventoryResponse(next.money.toResponse(), next.inventory(), signer.sign(next)))
        }

        post("/rescue") {
            val wallet = call.readGuest(call.receive<GuestRequest>().token, signer) ?: return@post
            if (Shop.hasBalls(wallet.items)) {
                return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(STILL_BALLS))
            }
            val left = inventories.takeGuestRescue(wallet.id, LocalDate.now(clock))
            val next = if (left != null) wallet.withItems(mapOf(ShopConfig.BASIC_BALL to 1)) else wallet
            call.respond(
                GuestRescueResponse(left != null, left ?: 0, next.money.toResponse(), next.inventory(), signer.sign(next)),
            )
        }

        post("/checkout") {
            val request = call.receive<CheckoutRequest>()
            val wallet = call.readGuest(request.token, signer) ?: return@post
            val holdings = Holdings(wallet.money.pokedollars, wallet.items, wallet.cosmetics)
            when (val result = Shop.checkout(holdings, request.items)) {
                is CheckoutResult.Bought -> {
                    val next = wallet.copy(
                        money = Money(result.holdings.pokedollars, wallet.money.shinyTokens),
                        items = result.holdings.items,
                        cosmetics = result.holdings.cosmetics,
                    )
                    call.respond(
                        GuestCheckoutResponse(
                            result.charged,
                            result.gifts.toItems(),
                            next.money.toResponse(),
                            next.inventory(),
                            signer.sign(next),
                        ),
                    )
                }
                else -> call.respondRejected(result)
            }
        }
    }
}

private const val NO_BALL = "There is none of that ball left"
private const val STILL_BALLS = "There are balls left"

private fun GuestWallet.withItems(added: Map<String, Int>, starterGiven: Boolean = this.starterGiven) = copy(
    items = (items.keys + added.keys).associateWith { (items[it] ?: 0) + (added[it] ?: 0) },
    starterGiven = starterGiven,
)

private fun GuestWallet.inventory(starterPack: Int = 0) = inventoryResponse(items, cosmetics, starterPack)

/** A visitor's wallet, a new one without a token, or null after answering 400. */
private suspend fun RoutingCall.readGuest(token: String?, signer: GuestWalletSigner): GuestWallet? {
    val wallet = if (token == null) GuestWallet.empty() else signer.read(token)
    if (wallet == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse(INVALID_TOKEN))
    }
    return wallet
}

/** The ball of the body, or null after answering 400. */
private suspend fun RoutingCall.requireBall(request: ThrowRequest? = null): String? {
    val ball = (request ?: receive<ThrowRequest>()).ball
    if (!ballPattern.matches(ball) || !isBall(ball)) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("ball is not valid"))
        return null
    }
    return ball
}

private suspend fun RoutingCall.respondRejected(result: CheckoutResult) = when (result) {
    is CheckoutResult.Invalid -> respond(HttpStatusCode.BadRequest, ErrorResponse(result.reason))
    CheckoutResult.AlreadyOwned -> respond(HttpStatusCode.Conflict, ErrorResponse("A cosmetic in the cart is already yours"))
    is CheckoutResult.NotEnoughMoney ->
        respond(HttpStatusCode.PaymentRequired, ErrorResponse("The cart costs ${result.total} pokédollars, more than there is"))
    is CheckoutResult.Bought -> error("A purchase is not a rejection")
}
