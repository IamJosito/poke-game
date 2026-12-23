package dev.pokegame.items

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlin.random.Random

/** An item a wild Pokémon holds [chance] times out of 100. */
@Serializable
data class WildHeldItem(val id: String, val chance: Int)

@Serializable
private data class WildSpecies(val pokemonId: Int, val items: List<WildHeldItem>)

/** What the wild Pokémon hold in the newest game of each species; `scripts/held-items.mjs` writes it. */
object WildHeldItems {
    val BY_SPECIES: Map<Int, List<WildHeldItem>> by lazy {
        val resource = checkNotNull(WildHeldItems::class.java.getResource("/items/wild-held-items.json")) {
            "The items of the wild Pokémon are missing"
        }
        Json.decodeFromString<List<WildSpecies>>(resource.readText()).associate { it.pokemonId to it.items }
    }

    /** The item a wild one of that species holds, if any: a single roll, so it is never more than one. */
    fun roll(pokemonId: Int, random: Random): String? {
        val items = BY_SPECIES[pokemonId] ?: return null
        var left = random.nextInt(100)
        return items.firstOrNull {
            left -= it.chance
            left < 0
        }?.id
    }
}
