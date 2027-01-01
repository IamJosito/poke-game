package dev.pokegame.gift

import dev.pokegame.database.DateColumnType
import dev.pokegame.items.ItemGain
import dev.pokegame.items.ItemRarity
import dev.pokegame.items.gainItem
import dev.pokegame.prices.PriceList
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.walletOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import kotlin.random.Random

private object DailyGifts : Table("daily_gifts") {
    val userId = long("user_id")
    val day = registerColumn("day", DateColumnType())
    override val primaryKey = PrimaryKey(userId)
}

/** Whether today's gift is still to open, and when the next day begins. */
data class GiftStatus(val available: Boolean, val day: String, val secondsToNext: Long)

data class OpenedGift(val gain: ItemGain, val rarity: ItemRarity, val wallet: Money)

/** One gift a user a day, as [clock] tells it in Spain. [random] picks it. */
class DailyGiftRepository(
    private val database: Database,
    private val clock: Clock,
    private val random: Random = Random.Default,
) {
    suspend fun status(userId: Long): GiftStatus = query {
        val now = clock.instant()
        val today = giftDay(now)
        val claimed = DailyGifts.selectAll().where { DailyGifts.userId eq userId }
            .singleOrNull()?.get(DailyGifts.day)
        GiftStatus(claimed == null || claimed < today, today.toString(), secondsToNextGift(now))
    }

    /** Draws today's gift and gives it, or answers null when it was already claimed. */
    suspend fun claim(userId: Long, prices: PriceList): OpenedGift? = query {
        val today = giftDay(clock.instant())
        // Of two at once, the second waits for the first and then finds the day taken
        val taken = DailyGifts.update({ (DailyGifts.userId eq userId) and (DailyGifts.day less today) }) {
            it[day] = today
        } > 0 || DailyGifts.insertIgnore {
            it[DailyGifts.userId] = userId
            it[day] = today
        }.insertedCount > 0
        if (!taken) return@query null

        val item = drawGift(random)
        val gain = gainItem(userId, item.id, prices)
        OpenedGift(gain, item.rarity, walletOf(userId))
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
