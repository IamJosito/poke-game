package dev.pokegame.workshop

import dev.pokegame.items.GlobalItem
import dev.pokegame.items.giveObject
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.ShinyCosmetics
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shop.BallCatalog
import dev.pokegame.shop.BallEffects
import dev.pokegame.shop.cosmeticsOf
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.users.lockUser
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.upsert
import kotlin.random.Random

private object UnlockedRecipes : Table("unlocked_recipes") {
    val userId = long("user_id")
    val ballId = varchar("ball_id", 32)
    override val primaryKey = PrimaryKey(userId, ballId)
}

private object BallThrows : Table("ball_throws") {
    val userId = long("user_id")
    val ballType = varchar("ball_type", 32)
    val effectId = varchar("effect_id", 32)
    override val primaryKey = PrimaryKey(userId, ballType)
}

/** The effect put on [ball], the default one without a choice. Inside a transaction only. */
fun equippedEffectOf(userId: Long, ball: String): String = BallThrows
    .select(BallThrows.effectId)
    .where { (BallThrows.userId eq userId) and (BallThrows.ballType eq ball) }
    .singleOrNull()?.get(BallThrows.effectId) ?: BallEffects.DEFAULT

/**
 * What the effect put on [ball] adds to a capture that paid [base] pokédollars: 0 without a ball, an
 * effect or its level, or when the effect is no longer the user's. Inside a transaction only.
 */
fun effectBonusOf(userId: Long, ball: String?, base: Long): Long {
    if (ball == null || !BallEffects.exists(ball)) return 0
    val effect = equippedEffectOf(userId, ball)
    return if (BallEffects.usable(effect, cosmeticsOf(userId))) BallEffects.bonus(effect, base) else 0
}

/** The effects of the balls and, apart from them, the Sparkle of the shiny token shop. */
private fun effectExists(effect: String) = BallEffects.exists(effect) || effect == ShinyCosmetics.SPARKLE_EFFECT

/** Whether the user can put the effect on a ball. Inside a transaction only. */
private fun effectUsable(userId: Long, effect: String) = if (effect == ShinyCosmetics.SPARKLE_EFFECT) {
    hasShinyUpgrade(userId, ShinyCosmetics.SPARKLE_UPGRADE)
} else {
    BallEffects.usable(effect, cosmeticsOf(userId))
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
    return WorkshopCatalog.RECIPES.map { it.item }.filter { it in unlocked }
}

/** Unlocks every recipe for the user, without giving any item. Inside a transaction only. */
fun unlockAllRecipes(userId: Long) {
    val locked = WorkshopCatalog.RECIPES.map { it.item } - WorkshopCatalog.STARTING_RECIPE
    UnlockedRecipes.batchInsert(locked, ignore = true, shouldReturnGeneratedValues = false) {
        this[UnlockedRecipes.userId] = userId
        this[UnlockedRecipes.ballId] = it
    }
}

/** Leaves the user with the starting recipe only. Inside a transaction only. */
fun lockAllRecipes(userId: Long) {
    UnlockedRecipes.deleteWhere { UnlockedRecipes.userId eq userId }
}

/** Takes the Sparkle off the balls, for the reset of an account. Inside a transaction only. */
fun dropSparkleThrows(userId: Long) {
    BallThrows.deleteWhere { (BallThrows.userId eq userId) and (effectId eq ShinyCosmetics.SPARKLE_EFFECT) }
}

/** The quantity of every item of the user, and the recipes they can craft. */
data class WorkshopHoldings(val items: Map<String, Int>, val unlockedRecipes: List<String>)

/** One ball and the effect it throws with. */
data class BallThrow(val ballType: String, val effectId: String)

/** What happened when a user put an effect on a ball. Nothing changes unless it is [Equipped]. */
sealed interface EquipResult {
    data class Equipped(val throwOf: BallThrow) : EquipResult
    data object NotFound : EquipResult
    data object NotOwned : EquipResult
    data object RecipeLocked : EquipResult
}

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
class WorkshopRepository(
    private val database: Database,
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
    private val random: Random = Random.Default,
    /** What runs before the materials are read or spent, with the user's row locked: the automatic harvest */
    private val beforeMaterials: (userId: Long) -> Unit = {},
) {
    suspend fun holdings(userId: Long): WorkshopHoldings = query(userId) {
        WorkshopHoldings(itemsOf(userId), unlockedRecipesOf(userId))
    }

    /** The effect of each ball whose recipe is unlocked, in the order of the recipes. */
    suspend fun throws(userId: Long): List<BallThrow> = query(userId) {
        val chosen = BallThrows.select(BallThrows.ballType, BallThrows.effectId)
            .where { BallThrows.userId eq userId }
            .associate { it[BallThrows.ballType] to it[BallThrows.effectId] }
        unlockedRecipesOf(userId).map { BallThrow(it, chosen[it] ?: BallEffects.DEFAULT) }
    }

    /** Puts the effect on the ball: both must exist, the effect be the user's and the recipe unlocked. */
    suspend fun equip(userId: Long, ball: String, effect: String): EquipResult = query(userId) {
        when {
            ball !in BallCatalog.BALLS || !effectExists(effect) -> EquipResult.NotFound
            !effectUsable(userId, effect) -> EquipResult.NotOwned
            ball !in unlockedRecipesOf(userId) -> EquipResult.RecipeLocked
            else -> {
                BallThrows.upsert {
                    it[BallThrows.userId] = userId
                    it[ballType] = ball
                    it[effectId] = effect
                }
                EquipResult.Equipped(BallThrow(ball, effect))
            }
        }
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
        val freePercent = catalog.boughtFigure(userId, "master-workshop", "freeCraftPercent") ?: 0
        val result = Workshop.craft(itemsOf(userId), unlockedRecipesOf(userId), grid, ownedObjectsOf(userId), freePercent, random)
        if (result is CraftResult.Crafted) {
            result.items.forEach { (id, quantity) -> setItem(userId, id, quantity) }
            if (GlobalItem.of(result.item) != null) giveObject(userId, result.item)
        }
        result
    }

    private suspend fun <T> query(userId: Long, block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) {
            lockUser(userId)
            beforeMaterials(userId)
            lockWallet(userId)
            block()
        }
    }
}
