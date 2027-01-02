package dev.pokegame.prices

import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.admin.logPriceChange
import dev.pokegame.notices.NoticeHub
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.upsert
import java.time.Clock

private object ItemPrices : Table("item_prices") {
    val kind = varchar("kind", 16)
    val id = varchar("id", 32)
    val buy = long("buy").nullable()
    val sell = long("sell").nullable()
    override val primaryKey = PrimaryKey(kind, id)
}

enum class PriceType(val id: String) {
    BUY("buy"),
    SELL("sell"),
    ;

    companion object {
        fun of(id: String) = entries.firstOrNull { it.id == id }
    }
}

/**
 * The prices of the items. The API runs as a single instance, so they are read from the database
 * once and kept in memory, which each change updates. A change of a buy price is told to every
 * open stream of [notices] after the commit.
 */
class PriceRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val notices: NoticeHub = NoticeHub(),
    private val catalog: ShinyCatalog = ShinyCatalog.load(),
) {
    private val lock = Mutex()

    @Volatile
    private var cached: PriceList? = null

    /** What the user pays of each price of the shop and of the training zone, in percent. */
    suspend fun percentsOf(userId: Long): Pair<Int, Int> =
        query { catalog.shopPercentOf(userId) to catalog.trainingPercentOf(userId) }

    suspend fun current(): PriceList = cached ?: lock.withLock { loaded() }

    /**
     * Changes a price, with its line in the history, and answers the prices after it. Nothing is
     * written when it already was [price].
     */
    suspend fun set(adminId: Long, key: PriceKey, type: PriceType, price: Long): PriceList = lock.withLock {
        val before = loaded()
        val from = if (type == PriceType.BUY) before.buy(key) else before.sell(key)
        if (from == price) {
            return@withLock before
        }
        val old = before.overrideOf(key)
        val next = when (type) {
            // Back to the price of the code is no change to keep
            PriceType.BUY -> old.copy(buy = price.takeIf { it != PriceCatalog.BASE_PRICES[key] })
            PriceType.SELL -> old.copy(sell = price)
        }
        val details = buildJsonObject {
            put("kind", key.kind.id)
            put("itemId", key.id)
            put("priceType", type.id)
            put("from", JsonPrimitive(from))
            put("to", price)
        }
        // Not cancelled half way, or the memory could stay behind the database
        withContext(NonCancellable) {
            query {
                ItemPrices.upsert {
                    it[kind] = key.kind.id
                    it[id] = key.id
                    it[buy] = next.buy
                    it[sell] = next.sell
                }
                logPriceChange(adminId, details, clock.instant())
            }
            val after = before.with(key, next)
            cached = after
            if (type == PriceType.BUY) notices.pricesChanged()
            after
        }
    }

    /** Inside [lock] only. */
    private suspend fun loaded(): PriceList = cached ?: query {
        PriceList(
            ItemPrices.selectAll().mapNotNull { row ->
                // A row of something the code no longer has is ignored
                PriceKind.of(row[ItemPrices.kind])?.let {
                    PriceKey(it, row[ItemPrices.id]) to PriceOverride(row[ItemPrices.buy], row[ItemPrices.sell])
                }
            }.toMap(),
        )
    }.also { cached = it }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
