package dev.pokegame.shop

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.wallet.Berry
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.addCapped
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.time.Instant

/** What can be put in the cart. */
@Serializable
enum class ItemKind(
    /** How the API writes it, also in the keys of the cosmetics */
    val id: String,
) {
    @SerialName("ball") BALL("ball"),
    @SerialName("berry") BERRY("berry"),
    @SerialName("card-style") CARD_STYLE("card-style"),
    @SerialName("trainer-sprite") TRAINER_SPRITE("trainer-sprite"),
    @SerialName("theme") THEME("theme"),
    @SerialName("soundStyle") SOUND_STYLE("soundStyle"),
    @SerialName("effect") EFFECT("effect"),

    /** An item to hold in battle that is not a berry */
    @SerialName("held-item") HELD_ITEM("held-item"),
    ;

    /** Balls and berries are bought by the unit and kept in the inventory; the rest once */
    val stacks get() = this == BALL || this == BERRY
}

/** A line of the cart: [quantity] units of one item. What does not stack is bought once. */
@Serializable
data class CartLine(val kind: ItemKind, val id: String, val quantity: Int)

/** How a cosmetic is told apart from the others, in the inventory and in the database. */
fun cosmeticKey(kind: ItemKind, id: String) = "${kind.id}:$id"

/**
 * Everything a trainer has: their pokédollars, their items by id, the cosmetics they bought and the
 * [objects], the items to hold that are not berries, also the ones a Pokémon holds.
 */
data class Holdings(
    val pokedollars: Long,
    val items: Map<String, Int>,
    val cosmetics: Set<String>,
    val objects: Set<String> = emptySet(),
)

/** What a purchase did. Nothing changes unless it is [Bought]. */
sealed interface CheckoutResult {
    data class Bought(val holdings: Holdings, val charged: Long, val gifts: Map<String, Int>) : CheckoutResult
    data class Invalid(val reason: String) : CheckoutResult
    data object AlreadyOwned : CheckoutResult
    data class NotEnoughMoney(val total: Long) : CheckoutResult

    /** An item would go past [Limits.MAX_ITEMS] */
    data object ItemLimit : CheckoutResult

    /** The cart no longer costs what the buyer was shown */
    data object PriceChanged : CheckoutResult
}

/** A Workshop recipe item ends like its ball, such as `recipe-great-ball`, but is not one. */
fun isBall(itemId: String) = itemId.endsWith("-ball") && !itemId.startsWith("recipe-")

/** Whether it is one of the berries used while catching, not only to hold in battle */
fun isBerry(itemId: String) = BerryConfig.berry(itemId) != null

/** Whether only an account can have it: throw effects, and what only does something held in battle */
fun needsAccount(kind: ItemKind, id: String) = when (kind) {
    ItemKind.EFFECT, ItemKind.HELD_ITEM -> true
    ItemKind.BERRY -> !isBerry(id) && HeldItemCatalog.isBerry(id)
    else -> false
}

/** A berry working until [endsAt]. */
data class ActiveBerry(val id: String, val endsAt: Instant) {
    val berry: Berry get() = checkNotNull(BerryConfig.berry(id))

    /** Whether it still works at [now] */
    fun activeAt(now: Instant) = endsAt.isAfter(now)
}

/** What using a berry did. Nothing changes unless it is [Used]. */
sealed interface UseBerryResult {
    data class Used(val items: Map<String, Int>, val active: ActiveBerry) : UseBerryResult
    data object NotABerry : UseBerryResult
    data object NoneLeft : UseBerryResult
}

/** The rules of the berries, the same for trainers with and without an account. */
object Berries {
    /** The berry of [active] while it works at [now], or null */
    fun working(active: ActiveBerry?, now: Instant): Berry? = active?.takeIf { it.activeAt(now) }?.berry

    /**
     * Spends one [berryId] of [items] and makes it the active berry from [now] for
     * [BerryConfig.DURATION]. It replaces the one that was active, whatever was left of it.
     */
    fun use(items: Map<String, Int>, berryId: String, now: Instant): UseBerryResult {
        if (!isBerry(berryId)) {
            return UseBerryResult.NotABerry
        }
        val left = items[berryId] ?: 0
        if (left <= 0) {
            return UseBerryResult.NoneLeft
        }
        return UseBerryResult.Used(items + (berryId to left - 1), ActiveBerry(berryId, now.plus(BerryConfig.DURATION)))
    }

    /**
     * Of two active berries, the one that keeps working, as when a visitor logs in: the one that
     * ends later, which is the one used last.
     */
    fun latest(first: ActiveBerry?, second: ActiveBerry?, now: Instant): ActiveBerry? =
        listOfNotNull(first, second).filter { it.activeAt(now) }.maxByOrNull { it.endsAt }
}

/**
 * The rules of the shop, the same for trainers with and without an account. Prices come from
 * [ShopConfig] and [CosmeticCatalog], changed by the admins, never from the cart.
 */
object Shop {
    /** The price of one unit, or null when it is not sold */
    fun price(kind: ItemKind, id: String): Long? = when (kind) {
        ItemKind.BALL -> ShopConfig.BALL_PRICES[id]
        ItemKind.BERRY -> BerryConfig.berry(id)?.price ?: HeldItemCatalog.item(id)?.price?.takeIf { HeldItemCatalog.isBerry(id) }
        ItemKind.CARD_STYLE -> CosmeticCatalog.CARD_STYLE_PRICES[id]
        ItemKind.TRAINER_SPRITE -> CosmeticCatalog.TRAINER_SPRITE_PRICES[id]
        ItemKind.THEME -> CosmeticCatalog.THEME_PRICES[id]
        ItemKind.SOUND_STYLE -> CosmeticCatalog.SOUND_STYLE_PRICES[id]
        ItemKind.EFFECT -> BallEffects.price(id)
        ItemKind.HELD_ITEM -> HeldItemCatalog.item(id)?.price?.takeIf { HeldItemCatalog.isObject(id) }
    }

    /** Whether the cosmetic can be worn: free ones by anybody, the rest once bought */
    fun canWear(kind: ItemKind, id: String, cosmetics: Set<String>): Boolean =
        (price(kind, id) ?: 0) == 0L || cosmeticKey(kind, id) in cosmetics

    /**
     * Buys the whole cart or nothing. A ball comes as a gift for each [ShopConfig.BALLS_FOR_A_GIFT]
     * balls of any kind in it. [prices] are the ones charged, and [expectedTotal], if given, what
     * the buyer was shown: nothing is bought when the cart costs something else.
     */
    fun checkout(
        holdings: Holdings,
        cart: List<CartLine>,
        prices: (ItemKind, String) -> Long? = ::price,
        expectedTotal: Long? = null,
    ): CheckoutResult {
        validate(cart, prices)?.let { return CheckoutResult.Invalid(it) }
        val (objectLines, cosmeticLines) = cart.filter { !it.kind.stacks }.partition { it.kind == ItemKind.HELD_ITEM }
        val objects = objectLines.map { it.id }
        val cosmetics = cosmeticLines.map { cosmeticKey(it.kind, it.id) }
        if (cosmetics.any { it in holdings.cosmetics } || objects.any { it in holdings.objects }) {
            return CheckoutResult.AlreadyOwned
        }

        // Bought items have to fit whole; the gift ball only adds what fits
        if (cart.any { it.kind.stacks && (holdings.items[it.id] ?: 0) + it.quantity > Limits.MAX_ITEMS }) {
            return CheckoutResult.ItemLimit
        }

        val total = cart.sumOf { checkNotNull(prices(it.kind, it.id)) * it.quantity }
        if (expectedTotal != null && expectedTotal != total) {
            return CheckoutResult.PriceChanged
        }
        if (total > holdings.pokedollars) {
            return CheckoutResult.NotEnoughMoney(total)
        }

        val items = holdings.items.toMutableMap()
        cart.filter { it.kind.stacks }.forEach { items.merge(it.id, it.quantity, Int::plus) }
        // Only balls count for the gift ball
        val giftCount = cart.filter { it.kind == ItemKind.BALL }.sumOf { it.quantity } / ShopConfig.BALLS_FOR_A_GIFT
        val giftsBefore = items[ShopConfig.GIFT_BALL] ?: 0
        val giftsAfter = addCapped(giftsBefore, giftCount, Limits.MAX_ITEMS)
        val gifts = if (giftsAfter > giftsBefore) mapOf(ShopConfig.GIFT_BALL to giftsAfter - giftsBefore) else emptyMap()
        if (gifts.isNotEmpty()) {
            items[ShopConfig.GIFT_BALL] = giftsAfter
        }
        return CheckoutResult.Bought(
            Holdings(holdings.pokedollars - total, items, holdings.cosmetics + cosmetics, holdings.objects + objects),
            total,
            gifts,
        )
    }

    private fun validate(cart: List<CartLine>, prices: (ItemKind, String) -> Long?): String? {
        if (cart.isEmpty() || cart.size > ShopConfig.MAX_CART_LINES) {
            return "items must have from 1 to ${ShopConfig.MAX_CART_LINES} lines"
        }
        if (cart.map { it.kind to it.id }.toSet().size != cart.size) {
            return "each item can only be once in the cart"
        }
        for (line in cart) {
            val price = prices(line.kind, line.id)
            when {
                // The effects of level 0 are got for nothing
                price == null || (price <= 0 && line.kind != ItemKind.EFFECT) -> return "${line.id} is not sold"
                line.kind.stacks && line.quantity !in 1..ShopConfig.MAX_QUANTITY ->
                    return "quantity must be between 1 and ${ShopConfig.MAX_QUANTITY}"
                line.kind == ItemKind.HELD_ITEM && line.quantity != 1 -> return "an item to hold is bought once"
                !line.kind.stacks && line.quantity != 1 -> return "a cosmetic is bought once"
            }
        }
        return null
    }

    /** Takes one ball for a throw; null when there is none of it */
    fun throwBall(items: Map<String, Int>, ball: String): Map<String, Int>? {
        val left = items[ball] ?: 0
        return if (left > 0) items + (ball to left - 1) else null
    }

    /** Throws away [quantity] units of one item; null when there are fewer of it */
    fun discard(items: Map<String, Int>, itemId: String, quantity: Int): Map<String, Int>? {
        require(quantity > 0) { "quantity must be positive" }
        val left = items[itemId] ?: 0
        return if (left >= quantity) items + (itemId to left - quantity) else null
    }

    fun hasBalls(items: Map<String, Int>) = items.any { (id, quantity) -> isBall(id) && quantity > 0 }
}
