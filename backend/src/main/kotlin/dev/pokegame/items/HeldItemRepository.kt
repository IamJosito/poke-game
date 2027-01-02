package dev.pokegame.items

import dev.pokegame.captures.holdersOf
import dev.pokegame.captures.takeOff
import dev.pokegame.shop.itemsOf
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/** The items of each user but the berries, also while a Pokémon holds them, and the global ones */
private object HeldItems : Table("held_items") {
    val userId = long("user_id")
    val itemId = varchar("item_id", 32)
    val enabled = bool("enabled").default(true)

    override val primaryKey = PrimaryKey(userId, itemId)
}

/** [quantity] units without a holder, and the copies that hold one each. */
data class OwnedHeldItem(val id: String, val quantity: Int, val copyIds: List<Long>)

/** The items to hold the user has, but the berries. Inside a transaction only. */
internal fun ownedObjectsOf(userId: Long): Set<String> = HeldItems
    .select(HeldItems.itemId)
    .where { HeldItems.userId eq userId }
    .mapTo(mutableSetOf()) { it[HeldItems.itemId] }

/** The global items the user has, and whether each one is enabled. Inside a transaction only. */
private fun globalItemsOf(userId: Long): Map<GlobalItem, Boolean> = HeldItems
    .select(HeldItems.itemId, HeldItems.enabled)
    .where { (HeldItems.userId eq userId) and (HeldItems.itemId inList GlobalItem.entries.map { it.id }) }
    .associate { checkNotNull(GlobalItem.of(it[HeldItems.itemId])) to it[HeldItems.enabled] }

/** Those that count for the battles that start now. Inside a transaction only. */
fun enabledGlobalItems(userId: Long): Set<GlobalItem> = globalItemsOf(userId).filterValues { it }.keys

/**
 * Gives the user an item to hold that is not a berry, or a global one, which is enabled. False when they already have it, as there is
 * only one of each. Inside a transaction only.
 */
fun giveObject(userId: Long, itemId: String): Boolean {
    require(HeldItemCatalog.isObject(itemId) || GlobalItem.of(itemId) != null) { "$itemId is not an object" }
    return HeldItems.insertIgnore {
        it[HeldItems.userId] = userId
        it[HeldItems.itemId] = itemId
    }.insertedCount > 0
}

/**
 * Takes an item to hold that is not a berry from the user, also from the copy that holds it. False
 * when they do not have it. Inside a transaction only.
 */
fun takeObject(userId: Long, itemId: String): Boolean {
    takeOff(userId, itemId)
    return HeldItems.deleteWhere { (HeldItems.userId eq userId) and (HeldItems.itemId eq itemId) } > 0
}

/** Takes away every item to hold but the berries. Inside a transaction only. */
internal fun clearObjects(userId: Long) {
    HeldItems.deleteWhere { HeldItems.userId eq userId }
}

/** One of the three global items: whether the user has it and, only then, whether it is enabled */
data class GlobalItemState(val item: GlobalItem, val owned: Boolean, val enabled: Boolean)

/** The items to hold of each user. */
class HeldItemRepository(private val database: Database) {
    /** The three global items, in the order of [GlobalItem] */
    suspend fun globals(userId: Long): List<GlobalItemState> = withContext(Dispatchers.IO) {
        transaction(database) { globalStates(userId) }
    }

    /** Enables or disables one of them, and answers the three, or null when the user does not have it */
    suspend fun enable(userId: Long, item: GlobalItem, enabled: Boolean): List<GlobalItemState>? =
        withContext(Dispatchers.IO) {
            transaction(database) {
                val changed = HeldItems.update({ (HeldItems.userId eq userId) and (HeldItems.itemId eq item.id) }) {
                    it[HeldItems.enabled] = enabled
                }
                if (changed == 0) null else globalStates(userId)
            }
        }

    private fun globalStates(userId: Long): List<GlobalItemState> {
        val owned = globalItemsOf(userId)
        return GlobalItem.entries.map { GlobalItemState(it, it in owned, owned[it] == true) }
    }

    /** The ids of the items that are not berries, also the held ones, in alphabetical order. */
    suspend fun objects(userId: Long): List<String> = withContext(Dispatchers.IO) {
        transaction(database) { ownedObjectsOf(userId).sorted() }
    }

    /** What the user has, in the order of the catalog. */
    suspend fun owned(userId: Long): List<OwnedHeldItem> = withContext(Dispatchers.IO) {
        transaction(database) {
            // Held so that an item changing hands meanwhile is not seen twice, nor missed
            Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
            val objects = ownedObjectsOf(userId)
            val inventory = itemsOf(userId)
            val holders = holdersOf(userId)
            HeldItemCatalog.ITEMS.mapNotNull { (id) ->
                val copyIds = holders[id].orEmpty()
                val quantity = when {
                    HeldItemCatalog.isBerry(id) -> inventory[id] ?: 0
                    id in objects && copyIds.isEmpty() -> 1
                    else -> 0
                }
                OwnedHeldItem(id, quantity, copyIds).takeIf { quantity > 0 || copyIds.isNotEmpty() }
            }
        }
    }
}
