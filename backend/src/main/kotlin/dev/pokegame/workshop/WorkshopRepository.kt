package dev.pokegame.workshop

import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

private object UnlockedRecipes : Table("unlocked_recipes") {
    val userId = long("user_id")
    val ballId = varchar("ball_id", 32)
    override val primaryKey = PrimaryKey(userId, ballId)
}

/**
 * The balls whose recipe the user can craft, in the order of the catalog; the starting one is
 * always among them. Inside a transaction only.
 */
fun unlockedRecipesOf(userId: Long): List<String> {
    val unlocked = UnlockedRecipes
        .select(UnlockedRecipes.ballId)
        .where { UnlockedRecipes.userId eq userId }
        .map { it[UnlockedRecipes.ballId] }
        .toSet() + WorkshopCatalog.STARTING_RECIPE
    return WorkshopCatalog.RECIPES.map { it.ball }.filter { it in unlocked }
}

/** Unlocks every recipe for the user, without giving any item. Inside a transaction only. */
fun unlockAllRecipes(userId: Long) {
    val locked = WorkshopCatalog.RECIPES.map { it.ball } - WorkshopCatalog.STARTING_RECIPE
    UnlockedRecipes.batchInsert(locked, ignore = true, shouldReturnGeneratedValues = false) {
        this[UnlockedRecipes.userId] = userId
        this[UnlockedRecipes.ballId] = it
    }
}

/** Leaves the user with the starting recipe only. Inside a transaction only. */
fun lockAllRecipes(userId: Long) {
    UnlockedRecipes.deleteWhere { UnlockedRecipes.userId eq userId }
}

/** The quantity of every item of the user, and the recipes they can craft. */
data class WorkshopHoldings(val items: Map<String, Int>, val unlockedRecipes: List<String>)

/** What happened when a user used a recipe item. Nothing changes unless it is [Unlocked]. */
sealed interface UnlockResult {
    data class Unlocked(val unlockedRecipes: List<String>) : UnlockResult
    data object AlreadyUnlocked : UnlockResult
    data object NoRecipeItem : UnlockResult
}

/**
 * The materials, recipes and crafting of each user. The user's wallet is locked while they change,
 * as in the shop.
 */
class WorkshopRepository(private val database: Database) {
    suspend fun holdings(userId: Long): WorkshopHoldings = query(userId) {
        WorkshopHoldings(itemsOf(userId), unlockedRecipesOf(userId))
    }

    /** Spends the recipe item of [ball] to unlock its recipe. */
    suspend fun unlock(userId: Long, ball: String): UnlockResult = query(userId) {
        if (ball in unlockedRecipesOf(userId)) {
            return@query UnlockResult.AlreadyUnlocked
        }
        val item = WorkshopCatalog.recipeItem(ball)
        val left = itemsOf(userId)[item] ?: 0
        if (item !in WorkshopCatalog.RECIPE_ITEMS || left <= 0) {
            return@query UnlockResult.NoRecipeItem
        }
        setItem(userId, item, left - 1)
        UnlockedRecipes.insert {
            it[UnlockedRecipes.userId] = userId
            it[ballId] = ball
        }
        UnlockResult.Unlocked(unlockedRecipesOf(userId))
    }

    /** Spends the materials and adds the balls, or nothing. */
    suspend fun craft(userId: Long, grid: List<GridSlot?>): CraftResult = query(userId) {
        val result = Workshop.craft(itemsOf(userId), unlockedRecipesOf(userId), grid)
        if (result is CraftResult.Crafted) {
            result.items.forEach { (id, quantity) -> setItem(userId, id, quantity) }
        }
        result
    }

    private suspend fun <T> query(userId: Long, block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            lockWallet(userId)
            block()
        }
    }
}
