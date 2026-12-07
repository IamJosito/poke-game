package dev.pokegame.shop

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** What can be put in the cart. */
@Serializable
enum class ItemKind {
    @SerialName("ball") BALL,
    @SerialName("card-style") CARD_STYLE,
    @SerialName("trainer-sprite") TRAINER_SPRITE,
}

/** A line of the cart: [quantity] units of one item. Cosmetics are bought one at a time. */
@Serializable
data class CartLine(val kind: ItemKind, val id: String, val quantity: Int)

/** How a cosmetic is told apart from the others, in the inventory and in the database. */
fun cosmeticKey(kind: ItemKind, id: String) = "${kind.name.lowercase().replace('_', '-')}:$id"

/** Everything a trainer has: their pokédollars, their items by id and the cosmetics they bought. */
data class Holdings(val pokedollars: Long, val items: Map<String, Int>, val cosmetics: Set<String>)

/** What a purchase did. Nothing changes unless it is [Bought]. */
sealed interface CheckoutResult {
    data class Bought(val holdings: Holdings, val charged: Long, val gifts: Map<String, Int>) : CheckoutResult
    data class Invalid(val reason: String) : CheckoutResult
    data object AlreadyOwned : CheckoutResult
    data class NotEnoughMoney(val total: Long) : CheckoutResult
}

/** Poké Balls are the only items for now; berries come later. */
fun isBall(itemId: String) = itemId.endsWith("-ball")

/**
 * The rules of the shop, the same for trainers with and without an account. Prices come from
 * [ShopConfig] and [CosmeticCatalog], never from the cart.
 */
object Shop {
    /** The price of one unit, or null when it is not sold */
    fun price(kind: ItemKind, id: String): Long? = when (kind) {
        ItemKind.BALL -> ShopConfig.BALL_PRICES[id]
        ItemKind.CARD_STYLE -> CosmeticCatalog.CARD_STYLE_PRICES[id]
        ItemKind.TRAINER_SPRITE -> CosmeticCatalog.TRAINER_SPRITE_PRICES[id]
    }

    /** Whether the cosmetic can be worn: free ones by anybody, the rest once bought */
    fun canWear(kind: ItemKind, id: String, cosmetics: Set<String>): Boolean =
        (price(kind, id) ?: 0) == 0L || cosmeticKey(kind, id) in cosmetics

    /**
     * Buys the whole cart or nothing. A ball comes as a gift for each [ShopConfig.BALLS_FOR_A_GIFT]
     * balls of any kind in it.
     */
    fun checkout(holdings: Holdings, cart: List<CartLine>): CheckoutResult {
        validate(cart)?.let { return CheckoutResult.Invalid(it) }
        val cosmetics = cart.filter { it.kind != ItemKind.BALL }.map { cosmeticKey(it.kind, it.id) }
        if (cosmetics.any { it in holdings.cosmetics }) {
            return CheckoutResult.AlreadyOwned
        }

        val total = cart.sumOf { checkNotNull(price(it.kind, it.id)) * it.quantity }
        if (total > holdings.pokedollars) {
            return CheckoutResult.NotEnoughMoney(total)
        }

        val balls = cart.filter { it.kind == ItemKind.BALL }
        val giftCount = balls.sumOf { it.quantity } / ShopConfig.BALLS_FOR_A_GIFT
        val gifts = if (giftCount > 0) mapOf(ShopConfig.GIFT_BALL to giftCount) else emptyMap()
        val items = holdings.items.toMutableMap()
        (balls.map { it.id to it.quantity } + gifts.toList()).forEach { (id, quantity) ->
            items.merge(id, quantity, Int::plus)
        }
        return CheckoutResult.Bought(
            Holdings(holdings.pokedollars - total, items, holdings.cosmetics + cosmetics),
            total,
            gifts,
        )
    }

    private fun validate(cart: List<CartLine>): String? {
        if (cart.isEmpty() || cart.size > ShopConfig.MAX_CART_LINES) {
            return "items must have from 1 to ${ShopConfig.MAX_CART_LINES} lines"
        }
        if (cart.map { it.kind to it.id }.toSet().size != cart.size) {
            return "each item can only be once in the cart"
        }
        for (line in cart) {
            val price = price(line.kind, line.id)
            when {
                price == null || price <= 0 -> return "${line.id} is not sold"
                line.kind == ItemKind.BALL && line.quantity !in 1..ShopConfig.MAX_QUANTITY ->
                    return "quantity must be between 1 and ${ShopConfig.MAX_QUANTITY}"
                line.kind != ItemKind.BALL && line.quantity != 1 -> return "a cosmetic is bought once"
            }
        }
        return null
    }

    /** Takes one ball for a throw; null when there is none of it */
    fun throwBall(items: Map<String, Int>, ball: String): Map<String, Int>? {
        val left = items[ball] ?: 0
        return if (left > 0) items + (ball to left - 1) else null
    }

    fun hasBalls(items: Map<String, Int>) = items.any { (id, quantity) -> isBall(id) && quantity > 0 }
}
