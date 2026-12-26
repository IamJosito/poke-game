package dev.pokegame.shop

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.admin.BatchLine
import dev.pokegame.admin.BatchResource
import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.UNIQUE_POKEMON
import dev.pokegame.captures.newPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.prices.PriceRepository
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.GuestWallet
import dev.pokegame.wallet.GuestWalletSigner
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.SealedCopy
import dev.pokegame.wallet.addCapped
import dev.pokegame.wallet.plusCapped
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

@Serializable
data class ItemResponse(val id: String, val quantity: Int)

/**
 * The berry working: until [endsAt], which is [secondsLeft] from the answer, so the countdown does
 * not depend on the clock of the device.
 */
@Serializable
data class ActiveBerryResponse(val id: String, val endsAt: String, val secondsLeft: Long)

/**
 * The inventory in its sections, and the cosmetics bought apart. [starterBatch] is what was given
 * just now as the starting batch, so the app can say so once, and [starterPack] how many Poké Balls
 * are among it. [activeBerry] is the berry working, null when there is none or its time is up.
 */
@Serializable
data class InventoryResponse(
    val pokeballs: List<ItemResponse>,
    val berries: List<ItemResponse>,
    val cosmetics: List<String>,
    val starterPack: Int = 0,
    val starterBatch: List<JsonObject> = emptyList(),
    val activeBerry: ActiveBerryResponse? = null,
)

@Serializable
data class ThrowRequest(val ball: String, val token: String? = null)

@Serializable
data class UseBerryRequest(val berry: String, val token: String? = null)

@Serializable
data class DiscardRequest(val itemId: String, val quantity: Int, val token: String? = null)

/** [total] is what the app showed the cart costs, to not charge a price it did not show. */
@Serializable
data class CheckoutRequest(val items: List<CartLine>, val token: String? = null, val total: Long? = null)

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

/**
 * What a visitor has after the request, and the new signed token to keep it. [copies] are the
 * Pokémon of the starting batch, sealed, when it was just given.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class GuestInventoryResponse(
    val wallet: WalletResponse,
    val inventory: InventoryResponse,
    val token: String,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val copies: List<CopyResponse> = emptyList(),
)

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

/** A throw effect: [id] is the id of its [ball]; [owned] is whether the user can use it. */
@Serializable
data class EffectResponse(val id: String, val ball: String, val level: Int, val price: Long, val owned: Boolean)

/** Ids of balls and berries; the keys of cosmetics, such as `theme:league`, do not match */
private val itemIdPattern = Regex("[a-z0-9-]{1,32}")

private const val INVALID_TOKEN = "token is not a wallet signed by this server"

private fun section(items: Map<String, Int>, belongs: (String) -> Boolean) =
    items.filter { (id, quantity) -> belongs(id) && quantity > 0 }.toSortedMap().map { (id, quantity) -> ItemResponse(id, quantity) }

/** Whole seconds left, rounded up, so a berry with some time left never shows 0 */
private fun ActiveBerry.toResponse(now: Instant) =
    ActiveBerryResponse(id, endsAt.toString(), (Duration.between(now, endsAt).toMillis() + 999) / 1000)

fun inventoryResponse(
    items: Map<String, Int>,
    cosmetics: Set<String>,
    now: Instant,
    starterBatch: List<BatchLine> = emptyList(),
    activeBerry: ActiveBerry? = null,
) = InventoryResponse(
    section(items, ::isBall),
    section(items, ::isBerry),
    cosmetics.sorted(),
    starterBatch.filter { (it.resource as? BatchResource.Item)?.itemId == ShopConfig.BASIC_BALL }
        .sumOf { it.applied }
        .toInt(),
    starterBatch.map { it.appliedJson() },
    activeBerry?.takeIf { it.activeAt(now) }?.toResponse(now),
)

fun Inventory.toResponse(now: Instant) = inventoryResponse(items, cosmetics, now, starterBatch, activeBerry)

private fun Map<String, Int>.toItems() = map { (id, quantity) -> ItemResponse(id, quantity) }

/**
 * The inventory and the shop, for users and for visitors. The browser says what it wants; the
 * server checks it can be done and works out every price and quantity.
 */
fun Route.shopRoutes(
    inventories: InventoryRepository,
    sessions: SessionRepository,
    signer: GuestWalletSigner,
    prices: PriceRepository,
    clock: Clock = Clock.systemUTC(),
) {
    route("/api/inventory") {
        // The first time, the starter pack comes with it
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(inventories.inventory(userId).toResponse(clock.instant()))
        }

        // A ball was thrown in the story mode; 409 when there is none of it
        post("/throws") {
            val userId = call.requireUserId(sessions) ?: return@post
            val ball = call.requireBall() ?: return@post
            val inventory = inventories.throwBall(userId, ball)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NO_BALL))
            call.respond(inventory.toResponse(clock.instant()))
        }

        // Throws away units of a ball or a berry; 409 when there are fewer than that
        post("/discard") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.requireDiscard() ?: return@post
            val inventory = inventories.discard(userId, request.itemId, request.quantity)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NOT_ENOUGH_ITEMS))
            call.respond(inventory.toResponse(clock.instant()))
        }

        // Spends a berry and makes it the one working for a while, in place of the one before;
        // 400 when it is not a berry of the shop and 409 when there is none of it
        post("/berries") {
            val userId = call.requireUserId(sessions) ?: return@post
            val berry = call.receive<UseBerryRequest>().berry
            val (result, inventory) = inventories.useBerry(userId, berry)
            if (result is UseBerryResult.Used) {
                call.respond(inventory.toResponse(clock.instant()))
            } else {
                call.respondRefusedBerry(result)
            }
        }

        // One basic ball when there is none left, a few times a day; 409 while there are balls
        post("/rescue") {
            val userId = call.requireUserId(sessions) ?: return@post
            val result = inventories.rescue(userId, LocalDate.now(clock))
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(STILL_BALLS))
            call.respond(
                RescueResponse(result.granted, result.left, result.inventory.toResponse(clock.instant())),
            )
        }
    }

    // The 38 throw effects with their price and whether the user can use them
    get("/api/shop/effects") {
        val userId = call.requireUserId(sessions) ?: return@get
        val owned = inventories.cosmetics(userId)
        call.respond(
            BallEffects.LEVELS.map { (id, level) ->
                EffectResponse(id, id, level, ShopConfig.EFFECT_PRICES.getValue(level), BallEffects.usable(id, owned))
            },
        )
    }

    // Buys the whole cart or nothing: 400 for a cart that makes no sense, 409 for a cosmetic
    // or an item to hold already owned or a total that is no longer the price, 402 when the money is not enough
    post("/api/shop/checkout") {
        val userId = call.requireUserId(sessions) ?: return@post
        val request = call.receive<CheckoutRequest>()
        val (result, balance, inventory) =
            inventories.checkout(userId, request.items, prices.current()::shop, request.total)
        if (result is CheckoutResult.Bought) {
            call.respond(
                CheckoutResponse(
                    result.charged,
                    result.gifts.toItems(),
                    balance.toResponse(),
                    inventory.toResponse(clock.instant()),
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
            val (next, given) = if (wallet.starterGiven) {
                wallet to emptyList()
            } else {
                wallet.withStartingBatch(inventories.startingResources())
            }
            call.respond(
                GuestInventoryResponse(
                    next.money.toResponse(),
                    next.inventory(clock, given),
                    signer.sign(next),
                    startingCopies(next.id, given, signer, clock.instant()),
                ),
            )
        }

        post("/berries") {
            val request = call.receive<UseBerryRequest>()
            val wallet = call.readGuest(request.token, signer) ?: return@post
            when (val result = Berries.use(wallet.items, request.berry, clock.instant())) {
                is UseBerryResult.Used -> {
                    val next = wallet.copy(items = result.items, activeBerry = result.active)
                    call.respond(GuestInventoryResponse(next.money.toResponse(), next.inventory(clock), signer.sign(next)))
                }
                else -> call.respondRefusedBerry(result)
            }
        }

        post("/throws") {
            val request = call.receive<ThrowRequest>()
            val wallet = call.readGuest(request.token, signer) ?: return@post
            val ball = call.requireBall(request) ?: return@post
            val items = Shop.throwBall(wallet.items, ball)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NO_BALL))
            val next = wallet.copy(items = items)
            call.respond(GuestInventoryResponse(next.money.toResponse(), next.inventory(clock), signer.sign(next)))
        }

        post("/discard") {
            val request = call.receive<DiscardRequest>()
            val wallet = call.readGuest(request.token, signer) ?: return@post
            call.requireDiscard(request) ?: return@post
            val items = Shop.discard(wallet.items, request.itemId, request.quantity)
                ?: return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(NOT_ENOUGH_ITEMS))
            val next = wallet.copy(items = items)
            call.respond(GuestInventoryResponse(next.money.toResponse(), next.inventory(clock), signer.sign(next)))
        }

        post("/rescue") {
            val wallet = call.readGuest(call.receive<GuestRequest>().token, signer) ?: return@post
            if (Shop.hasBalls(wallet.items)) {
                return@post call.respond(HttpStatusCode.Conflict, ErrorResponse(STILL_BALLS))
            }
            val left = inventories.takeGuestRescue(wallet.id, LocalDate.now(clock))
            val next = if (left != null) wallet.withItems(mapOf(ShopConfig.BASIC_BALL to 1)) else wallet
            call.respond(
                GuestRescueResponse(left != null, left ?: 0, next.money.toResponse(), next.inventory(clock), signer.sign(next)),
            )
        }

        post("/checkout") {
            val request = call.receive<CheckoutRequest>()
            if (request.items.any { it.kind == ItemKind.EFFECT }) {
                return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("throw effects need an account"))
            }
            request.items.firstOrNull { needsAccount(it.kind, it.id) }?.let {
                return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("${it.id} needs an account"))
            }
            val wallet = call.readGuest(request.token, signer) ?: return@post
            val holdings = Holdings(wallet.money.pokedollars, wallet.items, wallet.cosmetics)
            when (val result = Shop.checkout(holdings, request.items, prices.current()::shop, request.total)) {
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
                            next.inventory(clock),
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
private const val NOT_ENOUGH_ITEMS = "There are not that many of that item"

private fun GuestWallet.withItems(added: Map<String, Int>) = copy(
    items = (items.keys + added.keys).associateWith { addCapped(items[it] ?: 0, added[it] ?: 0, Limits.MAX_ITEMS) },
)

/**
 * The Pokémon of the starting batch a visitor was just given, for their browser to keep. Their uid
 * comes from the wallet and their place in the batch, so asking again with an older token of the same
 * wallet gives no more Pokémon to import.
 */
private fun startingCopies(
    walletId: UUID,
    given: List<BatchLine>,
    signer: GuestWalletSigner,
    now: Instant,
): List<CopyResponse> =
    given.flatMap { line ->
        val pokemon = line.resource as? BatchResource.Pokemon ?: return@flatMap emptyList()
        List(line.applied.toInt()) { pokemon }
    }.mapIndexed { index, pokemon ->
        val generated = newPokemon(pokemon.pokemonId, pokemon.shiny, checkNotNull(pokemon.level))
        SealedCopy.of(generated, now, fromAdmin = true, "starter:$walletId:$index", walletId.toString())
            .toGuestCopy(signer)
    }

/**
 * The wallet with the items and money of the starting batch, and what of it was given. The Pokémon
 * are only told, for the browser to keep, and a unique one comes once, as to an account.
 */
private fun GuestWallet.withStartingBatch(batch: List<BatchResource>): Pair<GuestWallet, List<BatchLine>> {
    var next = copy(starterGiven = true)
    val given = batch.map { resource ->
        val applied = when (resource) {
            // A visitor has no items to hold: they come with the account
            is BatchResource.Item -> if (HeldItemCatalog.isObject(resource.itemId)) 0L else {
                val before = next.items[resource.itemId] ?: 0
                next = next.withItems(mapOf(resource.itemId to resource.quantity.toInt()))
                (next.items.getValue(resource.itemId) - before).toLong()
            }
            is BatchResource.Money -> {
                val before = next.money
                next = next.copy(
                    money = before.plusCapped(
                        when (resource.currency) {
                            Currency.POKEDOLLARS -> Money(pokedollars = resource.quantity)
                            Currency.SHINY_TOKENS -> Money(shinyTokens = resource.quantity.toInt())
                        },
                    ),
                )
                (next.money.pokedollars - before.pokedollars) + (next.money.shinyTokens - before.shinyTokens)
            }
            is BatchResource.Pokemon -> if (resource.pokemonId in UNIQUE_POKEMON) 1L else resource.quantity
        }
        BatchLine(if (resource is BatchResource.Pokemon) resource.withoutItem() else resource, applied)
    }
    return next to given.filter { it.applied > 0 }
}

private fun GuestWallet.inventory(clock: Clock, starterBatch: List<BatchLine> = emptyList()) =
    inventoryResponse(items, cosmetics, clock.instant(), starterBatch, activeBerry)

private suspend fun RoutingCall.respondRefusedBerry(result: UseBerryResult) = when (result) {
    UseBerryResult.NotABerry -> respond(HttpStatusCode.BadRequest, ErrorResponse("berry is not a berry of the shop"))
    UseBerryResult.NoneLeft -> respond(HttpStatusCode.Conflict, ErrorResponse("There is none of that berry left"))
    is UseBerryResult.Used -> error("A berry used is not a refusal")
}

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
    if (!itemIdPattern.matches(ball) || !isBall(ball)) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("ball is not valid"))
        return null
    }
    return ball
}

/** The discard of the body, or null after answering 400. */
private suspend fun RoutingCall.requireDiscard(body: DiscardRequest? = null): DiscardRequest? {
    val request = body ?: receive<DiscardRequest>()
    val problem = when {
        !itemIdPattern.matches(request.itemId) -> "itemId is not valid"
        request.quantity < 1 -> "quantity must be at least 1"
        else -> return request
    }
    respond(HttpStatusCode.BadRequest, ErrorResponse(problem))
    return null
}

private suspend fun RoutingCall.respondRejected(result: CheckoutResult) = when (result) {
    is CheckoutResult.Invalid -> respond(HttpStatusCode.BadRequest, ErrorResponse(result.reason))
    CheckoutResult.AlreadyOwned -> respond(HttpStatusCode.Conflict, ErrorResponse("Something in the cart is already yours"))
    is CheckoutResult.NotEnoughMoney ->
        respond(HttpStatusCode.PaymentRequired, ErrorResponse("The cart costs ${result.total} pokédollars, more than there is"))
    CheckoutResult.ItemLimit -> respond(
        HttpStatusCode.Conflict,
        CodedErrorResponse("An item of the cart would go past ${Limits.MAX_ITEMS}", "ITEM_LIMIT"),
    )
    CheckoutResult.PriceChanged -> respond(
        HttpStatusCode.Conflict,
        CodedErrorResponse("The prices of the cart have changed", "PRICE_CHANGED"),
    )
    is CheckoutResult.Bought -> error("A purchase is not a rejection")
}
