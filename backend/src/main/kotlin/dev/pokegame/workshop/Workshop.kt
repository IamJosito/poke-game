package dev.pokegame.workshop

import kotlin.random.Random
import dev.pokegame.wallet.Limits
import kotlinx.serialization.Serializable

/** A slot of the crafting table with [quantity] units of one material. */
@Serializable
data class GridSlot(val itemId: String, val quantity: Int)

/** What crafting did. Nothing changes unless it is [Crafted]. */
sealed interface CraftResult {
    /**
     * [units] of [item] made in [crafts] crafts, [total] of them now. [items] has the new quantity
     * of every item of the inventory that changed, the balls too; what is not a ball is not in it.
     */
    data class Crafted(
        val item: String,
        val crafts: Int,
        val units: Int,
        val total: Int,
        val items: Map<String, Int>,
        /** How many of the [crafts] spent nothing */
        val free: Int = 0,
    ) : CraftResult

    data class Invalid(val reason: String) : CraftResult

    /** No recipe has that shape, or the user did not unlock it: both look the same */
    data object NoRecipe : CraftResult

    data object MissingMaterials : CraftResult

    /** What is crafted would go past [max]; there are [total] of them now */
    data class ItemLimit(val total: Int, val max: Int = Limits.MAX_ITEMS) : CraftResult
}

/** The rules of the crafting table. */
object Workshop {
    private const val SLOTS = 9

    /**
     * Crafts what [grid] makes, as many times as its slot with the fewest units allows, spending one
     * unit of each used slot per craft; what is not a ball, once, and only when it is not [owned]. Each craft spends
     * nothing [freePercent] times out of 100, though the materials of all of them have to be there. Recipes are not
     * mirrored.
     */
    fun craft(
        items: Map<String, Int>,
        unlocked: Collection<String>,
        grid: List<GridSlot?>,
        owned: Collection<String> = emptySet(),
        freePercent: Int = 0,
        random: Random = Random.Default,
    ): CraftResult {
        validate(grid)?.let { return CraftResult.Invalid(it) }
        val shape = grid.map { it?.itemId }
        val ball = WorkshopCatalog.RECIPES.firstOrNull { it.grid == shape && it.item in unlocked }
        val recipe = ball
            ?: WorkshopCatalog.ITEM_RECIPES.firstOrNull { it.grid == shape }
            ?: return CraftResult.NoRecipe

        val used = grid.filterNotNull()
        val placed = used.groupBy { it.itemId }.mapValues { (_, slots) -> slots.sumOf { it.quantity } }
        if (placed.any { (id, quantity) -> quantity > (items[id] ?: 0) }) {
            return CraftResult.MissingMaterials
        }

        val crafts = if (ball != null) used.minOf { it.quantity } else 1
        val units = crafts * recipe.yield
        val before = when {
            ball != null -> items[recipe.item] ?: 0
            recipe.item in owned -> 1
            else -> 0
        }
        val max = if (ball != null) Limits.MAX_ITEMS else 1
        if (before + units > max) {
            return CraftResult.ItemLimit(before, max)
        }

        val free = if (freePercent > 0) (1..crafts).count { random.nextInt(100) < freePercent } else 0
        val spent = used.groupingBy { it.itemId }.eachCount()
            .mapValues { (id, slots) -> items.getValue(id) - slots * (crafts - free) }
        val changed = if (ball != null) spent + (recipe.item to before + units) else spent
        return CraftResult.Crafted(recipe.item, crafts, units, before + units, changed, free)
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
