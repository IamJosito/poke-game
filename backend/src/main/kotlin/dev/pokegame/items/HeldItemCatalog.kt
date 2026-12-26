package dev.pokegame.items

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** A text in the two languages of the game. */
@Serializable
data class ItemText(val es: String, val en: String)

@Serializable
enum class ItemRarity {
    @SerialName("common") COMMON,
    @SerialName("uncommon") UNCOMMON,

    /** Won, never sold */
    @SerialName("rare") RARE,
}

/**
 * An item a Pokémon can hold, by its PokeAPI item name. [price] is null when it is not sold and
 * [icon], a file of the PokeAPI item sprites, when they have none.
 */
@Serializable
data class HeldItem(
    val id: String,
    val name: ItemText,
    val description: ItemText,
    val family: String,
    val rarity: ItemRarity,
    val price: Long?,
    val icon: String?,
)

/**
 * Every item that does something when it is held in battle. `scripts/held-items.mjs` writes it, with
 * the same copy for the frontend in `catalog/held-items.json`; a test checks both agree.
 */
object HeldItemCatalog {
    val ITEMS: List<HeldItem> by lazy {
        val resource = checkNotNull(HeldItemCatalog::class.java.getResource("/items/held-items.json")) {
            "The catalog of held items is missing"
        }
        Json.decodeFromString(resource.readText())
    }

    private val BY_ID by lazy { ITEMS.associateBy { it.id } }

    /** The items that are won and never sold */
    val RARE_IDS: List<String> by lazy { ITEMS.filter { it.rarity == ItemRarity.RARE }.map { it.id } }

    /** The item with that name, or null when it cannot be held */
    fun item(id: String): HeldItem? = BY_ID[id]

    /** Whether it is one of the berries, which pile up and are kept in the inventory */
    fun isBerry(id: String) = id.endsWith("-berry")

    /** Whether it is one of the items that are not berries, which are owned once and for good */
    fun isObject(id: String) = id in BY_ID && !isBerry(id)
}
