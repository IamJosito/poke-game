package dev.pokegame.shop

import dev.pokegame.users.lockUser
import dev.pokegame.prices.shopPercentOf
import dev.pokegame.prices.percentOf
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.admin.BatchLine
import dev.pokegame.admin.BatchResource
import dev.pokegame.admin.startingBatch
import dev.pokegame.captures.addCopies
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.clearObjects
import dev.pokegame.items.giveObject
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.items.takeObject
import dev.pokegame.shinyshop.ShinyCosmetics
import dev.pokegame.users.Users
import dev.pokegame.wallet.Applied
import dev.pokegame.shinyshop.LASTING_BERRIES
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shinyshop.lastingBerriesOf
import dev.pokegame.wallet.BerryConfig
import dev.pokegame.wallet.Limits
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addCapped
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.lockWallet
import java.sql.Timestamp
import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.ColumnType
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert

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
    override val primaryKey = PrimaryKey(userId, berryId)
}

private object RescueBalls : Table("rescue_balls") {
    val subject = varchar("subject", 64)
    val day = registerColumn("day", DateColumnType())
    val given = integer("given")
}

/**
 * The inventory, the cosmetics, what of the starting batch was given just now and the berries
 * working, the one with most time left first. Without Lasting Berries there is one at most, and
 * [lasting] says the user has it.
 */
data class Inventory(
    val items: Map<String, Int>,
    val cosmetics: Set<String>,
    val starterBatch: List<BatchLine> = emptyList(),
    val activeBerries: List<ActiveBerry> = emptyList(),
    val lasting: Boolean = false,
)

/** What happened when a trainer without balls asked for one. */
data class RescueResult(val granted: Boolean, val left: Int, val inventory: Inventory)

/** What happened when a user used a berry: the inventory after it, unless it was refused. */
data class AccountBerryUse(val result: UseBerryResult, val inventory: Inventory)

/** A purchase of an account: what [Shop.checkout] said, and the balance after it. */
data class AccountCheckout(val result: CheckoutResult, val balance: Money, val inventory: Inventory)

/**
 * Takes one rescue ball of the user for [day] when there are any left, and returns how many are
 * left after it, or null when there were none. Inside a transaction only.
 */
private fun takeRescueBall(userId: Long, day: LocalDate): Int? {
    val subject = "user:$userId"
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

/** The berries of the user that work at [now], the one with most time left first. Inside a transaction only. */
fun activeBerriesOf(userId: Long, now: Instant): List<ActiveBerry> = ActiveBerries
    .select(ActiveBerries.berryId, ActiveBerries.endsAt)
    .where { ActiveBerries.userId eq userId }
    .map { ActiveBerry(it[ActiveBerries.berryId], it[ActiveBerries.endsAt]) }
    .filter { it.activeAt(now) && BerryConfig.berry(it.id) != null }
    .sortedWith(compareByDescending<ActiveBerry> { it.endsAt }.thenBy { it.id })

/**
 * Makes [active] a working berry of the user: the only one, or, when [alongside] the others, one more. The same
 * berry already working starts again. Inside a transaction only.
 */
fun setActiveBerry(userId: Long, active: ActiveBerry, alongside: Boolean = false) {
    if (!alongside) ActiveBerries.deleteWhere { ActiveBerries.userId eq userId }
    ActiveBerries.upsert {
        it[ActiveBerries.userId] = userId
        it[berryId] = active.id
        it[endsAt] = active.endsAt
    }
}

/** Adds [cosmetics], as `theme:league`, to those of the user. Inside a transaction only. */
private fun addCosmetics(userId: Long, cosmetics: Set<String>) {
    OwnedCosmetics.batchInsert(cosmetics, ignore = true, shouldReturnGeneratedValues = false) {
        this[OwnedCosmetics.userId] = userId
        this[OwnedCosmetics.cosmeticId] = it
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
    addCosmetics(userId, PAID_COSMETICS)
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
    // The looks of the shiny shop go too: the upgrades that give them are taken away with the rest
    val paidCard = worn[Users.cardStyle] in CosmeticCatalog.CARD_STYLE_PRICES ||
        worn[Users.cardStyle] == ShinyCosmetics.IRIDESCENT_CARD
    val paidTheme = worn[Users.theme] in CosmeticCatalog.THEME_PRICES ||
        worn[Users.theme] == ShinyCosmetics.IRIDESCENT_THEME
    val wearsPaid = worn[Users.trainerSprite] in CosmeticCatalog.TRAINER_SPRITE_PRICES ||
        paidCard ||
        paidTheme ||
        worn[Users.soundStyle] in CosmeticCatalog.SOUND_STYLE_PRICES
    // An UPDATE without columns fails, so nothing is written when only free ones are worn
    if (!wearsPaid) return
    Users.update({ Users.id eq userId }) {
        if (worn[Users.trainerSprite] in CosmeticCatalog.TRAINER_SPRITE_PRICES) it[trainerSprite] = null
        if (paidCard) it[cardStyle] = null
        if (paidTheme) it[theme] = null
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
class InventoryRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
    /** What runs before materials are spent, with the user's row locked: the automatic harvest of the farm */
    private val beforeSpending: (userId: Long) -> Unit = {},
) {
    private fun inventoryOf(userId: Long, starterBatch: List<BatchLine> = emptyList()) =
        Inventory(
            itemsOf(userId),
            cosmeticsOf(userId),
            starterBatch,
            activeBerriesOf(userId, clock.instant()),
            hasShinyUpgrade(userId, LASTING_BERRIES),
        )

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
        lockUser(userId)
        beforeSpending(userId)
        Shop.discard(itemsOf(userId), itemId, quantity)?.let {
            setItem(userId, itemId, it.getValue(itemId))
            inventoryOf(userId)
        }
    }

    /**
     * Spends one [berry] the user has and makes it their active berry from now on, in place of the
     * one before, or alongside the others with Lasting Berries. Nothing changes when it is not a berry or they have
     * none of it.
     */
    suspend fun useBerry(userId: Long, berry: String): AccountBerryUse = query {
        val lasting = catalog.lastingBerriesOf(userId)
        when (val result = Berries.use(itemsOf(userId), berry, clock.instant(), lasting ?: BerryConfig.DURATION)) {
            is UseBerryResult.Used -> {
                setItem(userId, berry, result.items.getValue(berry))
                setActiveBerry(userId, result.active, alongside = lasting != null)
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
        val left = takeRescueBall(userId, day) ?: return@query RescueResult(false, 0, inventoryOf(userId))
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
        val percent = catalog.shopPercentOf(userId)
        val discounted = { kind: ItemKind, id: String -> prices(kind, id)?.let { percentOf(it, percent) } }
        when (val result = Shop.checkout(holdings, cart, discounted, expectedTotal)) {
            is CheckoutResult.Bought -> {
                val after = addToWallet(userId, Money(-result.charged))
                result.holdings.items.filter { (id, quantity) -> items[id] != quantity }
                    .forEach { (id, quantity) -> setItem(userId, id, quantity) }
                addCosmetics(userId, result.holdings.cosmetics - cosmetics)
                (result.holdings.objects - objects).forEach { check(giveObject(userId, it)) { "$it was already owned" } }
                AccountCheckout(result, after, inventoryOf(userId))
            }
            else -> AccountCheckout(result, balance, inventoryOf(userId))
        }
    }

    /** The cosmetics the user bought, to know what they can wear. */
    suspend fun cosmetics(userId: Long): Set<String> = query { cosmeticsOf(userId) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
