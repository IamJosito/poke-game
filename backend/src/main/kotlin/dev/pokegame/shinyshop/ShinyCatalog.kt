package dev.pokegame.shinyshop

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * An upgrade of the shiny token shop: its [price] in tokens and the [group] it is shown in. [effect] holds the figures
 * of what it does, for whoever applies it. While it is not [available] nobody can buy it: it is turned on here once
 * its effect exists.
 */
@Serializable
data class ShinyUpgrade(
    val id: String,
    val group: String,
    val price: Int,
    val effect: Map<String, Double> = emptyMap(),
    val available: Boolean = false,
)

/** The upgrades on sale, in the order of the shop, read from `resources/shiny-shop/upgrades.json`. */
@Serializable
data class ShinyCatalog(val upgrades: List<ShinyUpgrade>) {
    fun find(id: String): ShinyUpgrade? = upgrades.firstOrNull { it.id == id }

    /** The upgrade with that [id], which has to exist. */
    operator fun get(id: String): ShinyUpgrade = requireNotNull(find(id)) { "Unknown upgrade $id" }

    companion object {
        fun load(): ShinyCatalog {
            val text = requireNotNull(ShinyCatalog::class.java.getResource("/shiny-shop/upgrades.json")).readText()
            return Json.decodeFromString(serializer(), text)
        }
    }
}
