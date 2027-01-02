package dev.pokegame.prices

import dev.pokegame.idle.Mine
import dev.pokegame.idle.Pickaxe
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.shop.BallCatalog
import dev.pokegame.shop.CosmeticCatalog
import dev.pokegame.shop.ItemKind
import dev.pokegame.shop.Shop
import dev.pokegame.shop.ShopConfig
import dev.pokegame.shop.isBerry
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.workshop.WorkshopCatalog
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** What has a price; [id] is how the API and the database write it. */
@Serializable
enum class PriceKind(val id: String) {
    @SerialName("ball") BALL("ball"),
    @SerialName("berry") BERRY("berry"),
    @SerialName("material") MATERIAL("material"),
    @SerialName("recipe") RECIPE("recipe"),
    @SerialName("card-style") CARD_STYLE("card-style"),
    @SerialName("trainer-sprite") TRAINER_SPRITE("trainer-sprite"),
    @SerialName("theme") THEME("theme"),
    @SerialName("soundStyle") SOUND_STYLE("soundStyle"),
    @SerialName("pickaxe") PICKAXE("pickaxe"),
    @SerialName("training") TRAINING("training"),
    @SerialName("held-item") HELD_ITEM("held-item"),
    @SerialName("item") ITEM("item"),
    ;

    companion object {
        fun of(id: String) = entries.firstOrNull { it.id == id }

        fun of(kind: ItemKind) = when (kind) {
            ItemKind.BALL -> BALL
            ItemKind.BERRY -> BERRY
            ItemKind.CARD_STYLE -> CARD_STYLE
            ItemKind.TRAINER_SPRITE -> TRAINER_SPRITE
            ItemKind.THEME -> THEME
            ItemKind.SOUND_STYLE -> SOUND_STYLE
            ItemKind.HELD_ITEM -> HELD_ITEM
            ItemKind.ITEM -> ITEM
            // Effects have fixed prices by level: admins cannot change them
            ItemKind.EFFECT -> throw IllegalArgumentException("effects have no admin price")
        }
    }
}

/** What the training zone charges: each stat point, move, nature and ability changed. */
object TrainingPrices {
    const val POINT = "point"
    const val MOVE = "move"
    const val NATURE = "nature"
    const val ABILITY = "ability"

    /** What each change costs while no admin changes it, in pokédollars */
    val DEFAULTS: Map<String, Long> = linkedMapOf(POINT to 5L, MOVE to 250L, NATURE to 500L, ABILITY to 500L)
}

/** One item; the kind tells apart ids that repeat, such as the material and the pickaxe `iron`. */
data class PriceKey(val kind: PriceKind, val id: String)

/** Every item with a price, and what it costs while no admin changes it. */
object PriceCatalog {
    /** In the order of the API; the value is null when it is not sold. */
    val BASE_PRICES: Map<PriceKey, Long?> = buildMap {
        fun sold(kind: ItemKind, id: String) = put(PriceKey(PriceKind.of(kind), id), Shop.price(kind, id))

        BallCatalog.BALLS.forEach { sold(ItemKind.BALL, it) }
        ShopConfig.ITEM_PRICES.keys.forEach { sold(ItemKind.ITEM, it) }
        BerryConfig.BERRIES.forEach { sold(ItemKind.BERRY, it.id) }
        val (heldBerries, objects) = HeldItemCatalog.ITEMS.partition { HeldItemCatalog.isBerry(it.id) }
        // The berries used while catching are held as well, and are here already
        heldBerries.filter { !isBerry(it.id) }.forEach { sold(ItemKind.BERRY, it.id) }
        WorkshopCatalog.MATERIALS.forEach { put(PriceKey(PriceKind.MATERIAL, it), null) }
        WorkshopCatalog.RECIPE_ITEMS.forEach { put(PriceKey(PriceKind.RECIPE, it), null) }
        // Only the paid cosmetics; the free ones have no price to change
        CosmeticCatalog.CARD_STYLE_PRICES.keys.forEach { sold(ItemKind.CARD_STYLE, it) }
        CosmeticCatalog.TRAINER_SPRITE_PRICES.keys.forEach { sold(ItemKind.TRAINER_SPRITE, it) }
        CosmeticCatalog.THEME_PRICES.keys.forEach { sold(ItemKind.THEME, it) }
        CosmeticCatalog.SOUND_STYLE_PRICES.keys.forEach { sold(ItemKind.SOUND_STYLE, it) }
        // The wooden pickaxe is everybody's from the start
        Mine.PICKAXES.filter { it.price > 0 }.forEach { put(PriceKey(PriceKind.PICKAXE, it.id), it.price) }
        TrainingPrices.DEFAULTS.forEach { (id, price) -> put(PriceKey(PriceKind.TRAINING, id), price) }
        // The rare ones have no price: they are won
        objects.forEach { sold(ItemKind.HELD_ITEM, it.id) }
    }
}

/** What an admin changed of one item; null keeps the price of the code. */
data class PriceOverride(val buy: Long? = null, val sell: Long? = null)

/** The prices at one time. It never changes, so a whole purchase reads the same ones. */
class PriceList(private val overrides: Map<PriceKey, PriceOverride> = emptyMap()) {
    /** What one unit costs, or null when it is not sold */
    fun buy(key: PriceKey): Long? = PriceCatalog.BASE_PRICES[key]?.let { overrides[key]?.buy ?: it }

    fun sell(key: PriceKey): Long? = overrides[key]?.sell

    /** As [Shop.price], with the changes of the admins */
    fun shop(kind: ItemKind, id: String): Long? =
        if (kind == ItemKind.EFFECT) Shop.price(kind, id) else buy(PriceKey(PriceKind.of(kind), id))

    fun pickaxe(pickaxe: Pickaxe): Long = buy(PriceKey(PriceKind.PICKAXE, pickaxe.id)) ?: pickaxe.price

    /** What one change of the training zone costs: a [TrainingPrices] id */
    fun training(id: String): Long = buy(PriceKey(PriceKind.TRAINING, id)) ?: TrainingPrices.DEFAULTS.getValue(id)

    /** The buy prices that are not the ones of the code, in the order of the catalog */
    fun changedBuys(): List<Pair<PriceKey, Long>> = PriceCatalog.BASE_PRICES.mapNotNull { (key, base) ->
        buy(key)?.takeIf { it != base }?.let { key to it }
    }

    fun overrideOf(key: PriceKey) = overrides[key] ?: PriceOverride()

    fun with(key: PriceKey, override: PriceOverride) = PriceList(overrides + (key to override))
}
