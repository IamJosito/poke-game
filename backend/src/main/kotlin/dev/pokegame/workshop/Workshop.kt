package dev.pokegame.workshop

import dev.pokegame.wallet.Limits
import kotlinx.serialization.Serializable

/** A slot of the crafting table with [quantity] units of one material. */
@Serializable
data class GridSlot(val itemId: String, val quantity: Int)

/** What crafting did. Nothing changes unless it is [Crafted]. */
sealed interface CraftResult {
    /**
     * [units] balls of [ball] made in [crafts] crafts, [total] of them now. [items] has the new
     * quantity of every item that changed, the balls too.
     */
    data class Crafted(
        val ball: String,
        val crafts: Int,
        val units: Int,
        val total: Int,
        val items: Map<String, Int>,
    ) : CraftResult

    data class Invalid(val reason: String) : CraftResult

    /** No recipe has that shape, or the user did not unlock it: both look the same */
    data object NoRecipe : CraftResult

    data object MissingMaterials : CraftResult

    /** The balls would go past [Limits.MAX_ITEMS]; there are [total] of them now */
    data class ItemLimit(val total: Int) : CraftResult
}

/** The rules of the crafting table. */
object Workshop {
    private const val SLOTS = 9

    /**
     * Crafts what [grid] makes, as many times as its slot with the fewest units allows, spending one
     * unit of each used slot per craft. Recipes are not mirrored.
     */
    fun craft(items: Map<String, Int>, unlocked: Collection<String>, grid: List<GridSlot?>): CraftResult {
        validate(grid)?.let { return CraftResult.Invalid(it) }
        val shape = grid.map { it?.itemId }
        val recipe = WorkshopCatalog.RECIPES.firstOrNull { it.grid == shape && it.ball in unlocked }
            ?: return CraftResult.NoRecipe

        val used = grid.filterNotNull()
        val placed = used.groupBy { it.itemId }.mapValues { (_, slots) -> slots.sumOf { it.quantity } }
        if (placed.any { (id, quantity) -> quantity > (items[id] ?: 0) }) {
            return CraftResult.MissingMaterials
        }

        val crafts = used.minOf { it.quantity }
        val units = crafts * recipe.yield
        val balls = items[recipe.ball] ?: 0
        if (balls + units > Limits.MAX_ITEMS) {
            return CraftResult.ItemLimit(balls)
        }

        val spent = used.groupingBy { it.itemId }.eachCount()
            .mapValues { (id, slots) -> items.getValue(id) - slots * crafts }
        return CraftResult.Crafted(recipe.ball, crafts, units, balls + units, spent + (recipe.ball to balls + units))
    }

    private fun validate(grid: List<GridSlot?>): String? = when {
        grid.size != SLOTS -> "grid must have $SLOTS slots"
        grid.all { it == null } -> "grid is empty"
        grid.filterNotNull().any { it.itemId !in WorkshopCatalog.MATERIALS } -> "only materials go on the table"
        grid.filterNotNull().any { it.quantity !in 1..Limits.MAX_ITEMS } ->
            "quantity must be between 1 and ${Limits.MAX_ITEMS}"
        else -> null
    }
}
