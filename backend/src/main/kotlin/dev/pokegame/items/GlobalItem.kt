package dev.pokegame.items

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * The items that are not held: once owned they count for the whole team while they are enabled. They
 * are kept in `held_items` with the other items there is one of, and are enabled from the start.
 */
@Serializable
enum class GlobalItem(val id: String) {
    /** Those that have not fought get experience too. Only crafted in the Workshop */
    @SerialName("exp-share")
    EXP_SHARE("exp-share"),

    @SerialName("lucky-egg")
    LUCKY_EGG("lucky-egg"),

    @SerialName("amulet-coin")
    AMULET_COIN("amulet-coin"),
    ;

    companion object {
        fun of(id: String?): GlobalItem? = entries.firstOrNull { it.id == id }
    }
}
