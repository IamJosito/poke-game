package dev.pokegame.shop

import dev.pokegame.admin.BatchLine
import dev.pokegame.admin.BatchResource
import dev.pokegame.admin.startingBatch
import dev.pokegame.captures.addCopies
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.clearObjects
import dev.pokegame.items.giveObject
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.items.takeObject
import dev.pokegame.users.Users
import dev.pokegame.wallet.Applied
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addCapped
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import kotlin.math.abs
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.changeWallet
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
import java.sql.Timestamp
import java.time.Clock
import java.time.Instant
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

/** A TIMESTAMPTZ column the server writes. */
private class InstantColumnType : ColumnType<Instant>() {
    override fun sqlType() = "TIMESTAMPTZ"

    override fun valueFromDB(value: Any): Instant = (value as Timestamp).toInstant()

    override fun notNullValueToDB(value: Instant): Any = Timestamp.from(value)
}

private object ActiveBerries : Table("active_berries") {
    val userId = long("user_id")
    val berryId = varchar("berry_id", 32)
    val endsAt = registerColumn("ends_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId)
}

private object RescueBalls : Table("rescue_balls") {
    val subject = varchar("subject", 64)
    val day = registerColumn("day", DateColumnType())
    val given = integer("given")
}

/**
 * The inventory, the cosmetics, what of the starting batch was given just now and the berry
 * working, if any.
 */
data class Inventory(
    val items: Map<String, Int>,
    val cosmetics: Set<String>,
    val starterBatch: List<BatchLine> = emptyList(),
    val activeBerry: ActiveBerry? = null,
)

/** What happened when a trainer without balls asked for one. */
data class RescueResult(val granted: Boolean, val left: Int, val inventory: Inventory)

/** What happened when a user used a berry: the inventory after it, unless it was refused. */
data class AccountBerryUse(val result: UseBerryResult, val inventory: Inventory)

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

/** The berry of the user while it works at [now], or null. Inside a transaction only. */
fun activeBerryOf(userId: Long, now: Instant): ActiveBerry? = ActiveBerries
    .select(ActiveBerries.berryId, ActiveBerries.endsAt)
    .where { ActiveBerries.userId eq userId }
    .singleOrNull()
    ?.let { ActiveBerry(it[ActiveBerries.berryId], it[ActiveBerries.endsAt]) }
    ?.takeIf { it.activeAt(now) && BerryConfig.berry(it.id) != null }

/** Makes [active] the one berry of the user, replacing the one before. Inside a transaction only. */
fun setActiveBerry(userId: Long, active: ActiveBerry) {
    ActiveBerries.upsert {
        it[ActiveBerries.userId] = userId
        it[berryId] = active.id
        it[endsAt] = active.endsAt
    }
}

/**
 * Adds [items] and [cosmetics] to what the user has, as a visitor's do when they log in, and marks
 * the starter pack as given when [starterGiven]. A visitor's [activeBerry] goes with them unless
 * the account has one that works longer. Inside a transaction only.
 */
fun addHoldings(
    userId: Long,
    items: Map<String, Int>,
    cosmetics: Set<String>,
    starterGiven: Boolean,
    activeBerry: ActiveBerry? = null,
    now: Instant = Instant.now(),
) {
    Berries.latest(activeBerryOf(userId, now), activeBerry, now)
        ?.takeIf { it == activeBerry }
        ?.let { setActiveBerry(userId, it) }
    addItems(userId, items)
    OwnedCosmetics.batchInsert(cosmetics, ignore = true, shouldReturnGeneratedValues = false) {
        this[OwnedCosmetics.userId] = userId
        this[OwnedCosmetics.cosmeticId] = it
    }
    if (starterGiven) {
        Users.update({ Users.id eq userId }) { it[starterPackGiven] = true }
    }
}

/** Adds each of [items] up to [Limits.MAX_ITEMS]. */
private fun addItems(userId: Long, items: Map<String, Int>) {
    if (items.none { it.value > 0 }) {
        return
    }
    val current = itemsOf(userId)
    for ((id, quantity) in items.filterValues { it > 0 }) {
        val before = current[id] ?: 0
        val after = addCapped(before, quantity, Limits.MAX_ITEMS)
        if (after != before || id !in current) {
            setItem(userId, id, after)
        }
    }
}

/**
 * Gives the user the starting batch, as much of each line as fits, and answers what really went
 * in. Inside a transaction only.
 */
private fun giveStartingBatch(userId: Long): List<BatchLine> {
    val batch = startingBatch()
    val pokemon = batch.filterIsInstance<BatchResource.Pokemon>()
    val added = addCopies(userId, pokemon.map { it.toNewCopies() })
    val copies = pokemon.zip(added).toMap()
    return batch.map { resource ->
        val applied = when (resource) {
            is BatchResource.Item -> changeItem(userId, resource.itemId, resource.quantity.toInt(), true).applied
            is BatchResource.Money -> changeWallet(userId, resource.currency, resource.quantity, true).applied
            is BatchResource.Pokemon -> copies.getValue(resource).count.toLong()
        }
        BatchLine(resource, applied, copies[resource]?.heldItemSkipped == true)
    }.filter { it.applied > 0 }
}

/**
 * Gives [quantity] of [itemId] up to [Limits.MAX_ITEMS], or takes it when [give] is false, never
 * below 0. There is only one of each item to hold but the berries, and taking it also takes it from
 * the Pokémon that holds it. Inside a transaction only.
 */
fun changeItem(userId: Long, itemId: String, quantity: Int, give: Boolean): Applied {
    if (HeldItemCatalog.isObject(itemId)) {
        val changed = if (give) giveObject(userId, itemId) else takeObject(userId, itemId)
        return Applied(if (changed) 1 else 0, if (give) 1 else 0)
    }
    val current = itemsOf(userId)[itemId] ?: 0
    val total = if (give) addCapped(current, quantity, Limits.MAX_ITEMS) else (current - quantity).coerceAtLeast(0)
    if (total != current) {
        setItem(userId, itemId, total)
    }
    return Applied(abs(total - current).toLong(), total.toLong())
}

/** Every paid card style, trainer sprite, theme and sound style, as the keys of the owned cosmetics. */
val PAID_COSMETICS: Set<String> =
    CosmeticCatalog.CARD_STYLE_PRICES.keys.map { cosmeticKey(ItemKind.CARD_STYLE, it) }.toSet() +
        CosmeticCatalog.TRAINER_SPRITE_PRICES.keys.map { cosmeticKey(ItemKind.TRAINER_SPRITE, it) } +
        CosmeticCatalog.THEME_PRICES.keys.map { cosmeticKey(ItemKind.THEME, it) } +
        CosmeticCatalog.SOUND_STYLE_PRICES.keys.map { cosmeticKey(ItemKind.SOUND_STYLE, it) }

/** Gives the user every paid cosmetic they do not have yet. Inside a transaction only. */
fun unlockAllCosmetics(userId: Long) {
    OwnedCosmetics.batchInsert(PAID_COSMETICS, ignore = true, shouldReturnGeneratedValues = false) {
        this[OwnedCosmetics.userId] = userId
        this[OwnedCosmetics.cosmeticId] = it
    }
}

/**
 * Takes away the cosmetics bought, the inventory, the items to hold and the berry working, and the paid cosmetics the
 * user wears go back to the free ones. Inside a transaction only.
 */
fun clearHoldings(userId: Long) {
    OwnedCosmetics.deleteWhere { OwnedCosmetics.userId eq userId }
    InventoryItems.deleteWhere { InventoryItems.userId eq userId }
    clearObjects(userId)
    ActiveBerries.deleteWhere { ActiveBerries.userId eq userId }
    val worn = Users.select(Users.trainerSprite, Users.cardStyle, Users.theme, Users.soundStyle)
        .where { Users.id eq userId }.single()
    val wearsPaid = worn[Users.trainerSprite] in CosmeticCatalog.TRAINER_SPRITE_PRICES ||
        worn[Users.cardStyle] in CosmeticCatalog.CARD_STYLE_PRICES ||
        worn[Users.theme] in CosmeticCatalog.THEME_PRICES ||
        worn[Users.soundStyle] in CosmeticCatalog.SOUND_STYLE_PRICES
    // An UPDATE without columns fails, so nothing is written when only free ones are worn
    if (!wearsPaid) return
    Users.update({ Users.id eq userId }) {
        if (worn[Users.trainerSprite] in CosmeticCatalog.TRAINER_SPRITE_PRICES) it[trainerSprite] = null
        if (worn[Users.cardStyle] in CosmeticCatalog.CARD_STYLE_PRICES) it[cardStyle] = null
        if (worn[Users.theme] in CosmeticCatalog.THEME_PRICES) it[theme] = null
        if (worn[Users.soundStyle] in CosmeticCatalog.SOUND_STYLE_PRICES) it[soundStyle] = null
    }
}

internal fun itemsOf(userId: Long): Map<String, Int> = InventoryItems
    .select(InventoryItems.itemId, InventoryItems.quantity)
    .where { InventoryItems.userId eq userId }
    .forUpdate()
    .associate { it[InventoryItems.itemId] to it[InventoryItems.quantity] }
    .toSortedMap()

fun cosmeticsOf(userId: Long): Set<String> = OwnedCosmetics
    .select(OwnedCosmetics.cosmeticId)
    .where { OwnedCosmetics.userId eq userId }
    .map { it[OwnedCosmetics.cosmeticId] }
    .toSortedSet()

internal fun setItem(userId: Long, id: String, quantity: Int) {
    InventoryItems.upsert {
        it[InventoryItems.userId] = userId
        it[itemId] = id
        it[InventoryItems.quantity] = quantity
    }
}

/**
 * The items, cosmetics and active berry of each user. The user's wallet is locked while they
 * change. [clock] says when a berry starts and ends.
 */
class InventoryRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    private fun inventoryOf(userId: Long, starterBatch: List<BatchLine> = emptyList()) =
        Inventory(itemsOf(userId), cosmeticsOf(userId), starterBatch, activeBerryOf(userId, clock.instant()))

    /** What every new trainer gets, for visitors, who have no account to put it in. */
    suspend fun startingResources(): List<BatchResource> = query { startingBatch() }

    /** What the user has, after giving them the starting batch if they never got it. */
    suspend fun inventory(userId: Long): Inventory = query {
        val pending = Users.select(Users.starterPackGiven).where { Users.id eq userId }.forUpdate()
            .singleOrNull()?.get(Users.starterPackGiven) == false
        val given = if (pending) giveStartingBatch(userId) else emptyList()
        if (pending) {
            Users.update({ Users.id eq userId }) { it[starterPackGiven] = true }
        }
        inventoryOf(userId, given)
    }

    /** Takes one [ball] for a throw: the inventory after it, or null when the user has none of it. */
    suspend fun throwBall(userId: Long, ball: String): Inventory? = query {
        val items = itemsOf(userId)
        Shop.throwBall(items, ball)?.let {
            setItem(userId, ball, it.getValue(ball))
            inventoryOf(userId)
        }
    }

    /** Throws away [quantity] of [itemId]: the inventory after it, or null when the user has fewer. */
    suspend fun discard(userId: Long, itemId: String, quantity: Int): Inventory? = query {
        Shop.discard(itemsOf(userId), itemId, quantity)?.let {
            setItem(userId, itemId, it.getValue(itemId))
            inventoryOf(userId)
        }
    }

    /**
     * Spends one [berry] the user has and makes it their active berry from now on, in place of the
     * one before. Nothing changes when it is not a berry or they have none of it.
     */
    suspend fun useBerry(userId: Long, berry: String): AccountBerryUse = query {
        when (val result = Berries.use(itemsOf(userId), berry, clock.instant())) {
            is UseBerryResult.Used -> {
                setItem(userId, berry, result.items.getValue(berry))
                setActiveBerry(userId, result.active)
                AccountBerryUse(result, inventoryOf(userId))
            }
            else -> AccountBerryUse(result, inventoryOf(userId))
        }
    }

    /** One basic ball for a user who has none left, while there are rescues left today. */
    suspend fun rescue(userId: Long, day: LocalDate): RescueResult? = query {
        val items = itemsOf(userId)
        if (Shop.hasBalls(items)) {
            return@query null
        }
        val left = takeRescueBall("user:$userId", day) ?: return@query RescueResult(false, 0, inventoryOf(userId))
        addItems(userId, mapOf(ShopConfig.BASIC_BALL to 1))
        RescueResult(true, left, inventoryOf(userId))
    }

    /** Buys the whole cart with the user's money, or nothing, as [Shop.checkout] says. */
    suspend fun checkout(
        userId: Long,
        cart: List<CartLine>,
        prices: (ItemKind, String) -> Long? = Shop::price,
        expectedTotal: Long? = null,
    ): AccountCheckout = query {
        // The user first, as whatever else gives items to hold: two purchases never both see one missing
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
        val balance = lockWallet(userId)
        val items = itemsOf(userId)
        val cosmetics = cosmeticsOf(userId)
        val objects = ownedObjectsOf(userId)
        val holdings = Holdings(balance.pokedollars, items, cosmetics, objects)
        when (val result = Shop.checkout(holdings, cart, prices, expectedTotal)) {
            is CheckoutResult.Bought -> {
                val after = addToWallet(userId, Money(-result.charged))
                result.holdings.items.filter { (id, quantity) -> items[id] != quantity }
                    .forEach { (id, quantity) -> setItem(userId, id, quantity) }
                addHoldings(userId, emptyMap(), result.holdings.cosmetics - cosmetics, false)
                (result.holdings.objects - objects).forEach { check(giveObject(userId, it)) { "$it was already owned" } }
                AccountCheckout(result, after, inventoryOf(userId))
            }
            else -> AccountCheckout(result, balance, inventoryOf(userId))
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
