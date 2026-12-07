package dev.pokegame.shop

import dev.pokegame.users.Users
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ColumnType
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import java.time.LocalDate
import java.util.UUID

private object InventoryItems : Table("inventory_items") {
    val userId = long("user_id")
    val itemId = varchar("item_id", 32)
    val quantity = integer("quantity")
    override val primaryKey = PrimaryKey(userId, itemId)
}

private object OwnedCosmetics : Table("owned_cosmetics") {
    val userId = long("user_id")
    val cosmeticId = varchar("cosmetic_id", 80)
}

/** A DATE column, without the time of day. */
private class DateColumnType : ColumnType<LocalDate>() {
    override fun sqlType() = "DATE"

    override fun valueFromDB(value: Any): LocalDate = (value as java.sql.Date).toLocalDate()

    override fun notNullValueToDB(value: LocalDate): Any = java.sql.Date.valueOf(value)
}

private object RescueBalls : Table("rescue_balls") {
    val subject = varchar("subject", 64)
    val day = registerColumn("day", DateColumnType())
    val given = integer("given")
}

/** The inventory, the cosmetics and whether the starter pack was given just now. */
data class Inventory(val items: Map<String, Int>, val cosmetics: Set<String>, val starterGiven: Int = 0)

/** What happened when a trainer without balls asked for one. */
data class RescueResult(val granted: Boolean, val left: Int, val items: Map<String, Int>)

/** A purchase of an account: what [Shop.checkout] said, and the balance after it. */
data class AccountCheckout(val result: CheckoutResult, val balance: Money, val inventory: Inventory)

/**
 * Takes one rescue ball of [subject] for [day] when there are any left, and returns how many are
 * left after it, or null when there were none. Inside a transaction only.
 */
fun takeRescueBall(subject: String, day: LocalDate): Int? {
    RescueBalls.insertIgnore {
        it[RescueBalls.subject] = subject
        it[RescueBalls.day] = day
        it[given] = 0
    }
    val where = (RescueBalls.subject eq subject) and (RescueBalls.day eq day)
    val given = RescueBalls.select(RescueBalls.given).where { where }.forUpdate().single()[RescueBalls.given]
    if (given >= ShopConfig.RESCUE_BALLS_PER_DAY) {
        return null
    }
    RescueBalls.update({ where }) { it[RescueBalls.given] = RescueBalls.given + 1 }
    return ShopConfig.RESCUE_BALLS_PER_DAY - given - 1
}

/**
 * Adds [items] and [cosmetics] to what the user has, as a visitor's do when they log in, and marks
 * the starter pack as given when [starterGiven]. Inside a transaction only.
 */
fun addHoldings(userId: Long, items: Map<String, Int>, cosmetics: Set<String>, starterGiven: Boolean) {
    addItems(userId, items)
    OwnedCosmetics.batchInsert(cosmetics, ignore = true, shouldReturnGeneratedValues = false) {
        this[OwnedCosmetics.userId] = userId
        this[OwnedCosmetics.cosmeticId] = it
    }
    if (starterGiven) {
        Users.update({ Users.id eq userId }) { it[starterPackGiven] = true }
    }
}

private fun addItems(userId: Long, items: Map<String, Int>) {
    for ((id, quantity) in items.filterValues { it > 0 }) {
        InventoryItems.upsert(
            onUpdate = { it[InventoryItems.quantity] = InventoryItems.quantity + quantity },
        ) {
            it[InventoryItems.userId] = userId
            it[itemId] = id
            it[InventoryItems.quantity] = quantity
        }
    }
}

private fun itemsOf(userId: Long): Map<String, Int> = InventoryItems
    .select(InventoryItems.itemId, InventoryItems.quantity)
    .where { InventoryItems.userId eq userId }
    .forUpdate()
    .associate { it[InventoryItems.itemId] to it[InventoryItems.quantity] }
    .toSortedMap()

private fun cosmeticsOf(userId: Long): Set<String> = OwnedCosmetics
    .select(OwnedCosmetics.cosmeticId)
    .where { OwnedCosmetics.userId eq userId }
    .map { it[OwnedCosmetics.cosmeticId] }
    .toSortedSet()

private fun setItem(userId: Long, id: String, quantity: Int) {
    InventoryItems.upsert {
        it[InventoryItems.userId] = userId
        it[itemId] = id
        it[InventoryItems.quantity] = quantity
    }
}

/** The items and cosmetics of each user. The user's wallet is locked while they change. */
class InventoryRepository(private val database: Database) {
    /** What the user has, after giving them the starter pack if they never got it. */
    suspend fun inventory(userId: Long): Inventory = query {
        val pending = Users.select(Users.starterPackGiven).where { Users.id eq userId }.forUpdate()
            .singleOrNull()?.get(Users.starterPackGiven) == false
        if (pending) {
            addItems(userId, mapOf(ShopConfig.BASIC_BALL to ShopConfig.STARTER_BALLS))
            Users.update({ Users.id eq userId }) { it[starterPackGiven] = true }
        }
        Inventory(itemsOf(userId), cosmeticsOf(userId), if (pending) ShopConfig.STARTER_BALLS else 0)
    }

    /** Takes one [ball] for a throw: the items after it, or null when the user has none of it. */
    suspend fun throwBall(userId: Long, ball: String): Map<String, Int>? = query {
        val items = itemsOf(userId)
        Shop.throwBall(items, ball)?.also { setItem(userId, ball, it.getValue(ball)) }
    }

    /** One basic ball for a user who has none left, while there are rescues left today. */
    suspend fun rescue(userId: Long, day: LocalDate): RescueResult? = query {
        val items = itemsOf(userId)
        if (Shop.hasBalls(items)) {
            return@query null
        }
        val left = takeRescueBall("user:$userId", day) ?: return@query RescueResult(false, 0, items)
        addItems(userId, mapOf(ShopConfig.BASIC_BALL to 1))
        RescueResult(true, left, itemsOf(userId))
    }

    /** Buys the whole cart with the user's money, or nothing. */
    suspend fun checkout(userId: Long, cart: List<CartLine>): AccountCheckout = query {
        val balance = lockWallet(userId)
        val items = itemsOf(userId)
        val cosmetics = cosmeticsOf(userId)
        when (val result = Shop.checkout(Holdings(balance.pokedollars, items, cosmetics), cart)) {
            is CheckoutResult.Bought -> {
                val after = addToWallet(userId, Money(-result.charged))
                result.holdings.items.filter { (id, quantity) -> items[id] != quantity }
                    .forEach { (id, quantity) -> setItem(userId, id, quantity) }
                addHoldings(userId, emptyMap(), result.holdings.cosmetics - cosmetics, false)
                AccountCheckout(result, after, Inventory(itemsOf(userId), cosmeticsOf(userId)))
            }
            else -> AccountCheckout(result, balance, Inventory(items, cosmetics))
        }
    }

    /** One rescue ball for a visitor, counted by their wallet: how many are left, or null when none. */
    suspend fun takeGuestRescue(walletId: UUID, day: LocalDate): Int? = query { takeRescueBall("guest:$walletId", day) }

    /** The cosmetics the user bought, to know what they can wear. */
    suspend fun cosmetics(userId: Long): Set<String> = query { cosmeticsOf(userId) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
