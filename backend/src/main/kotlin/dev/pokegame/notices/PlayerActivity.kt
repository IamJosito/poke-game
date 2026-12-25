package dev.pokegame.notices

/**
 * What a player is doing, by the screen they have open. In order: with several tabs open, the first
 * one is what their friends see. [id] is its name in the API; any other screen has none.
 */
enum class PlayerActivity(val id: String) {
    BATTLE("battle"),
    CIRCLE("circle"),
    MEMORY("memory"),
    REFLEX("reflex"),
    STORY("story"),
    ;

    companion object {
        fun of(id: String): PlayerActivity? = entries.find { it.id == id }
    }
}
