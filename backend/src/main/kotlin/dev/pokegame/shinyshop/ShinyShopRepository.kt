package dev.pokegame.shinyshop

import dev.pokegame.users.lockUser
import dev.pokegame.database.InstantColumnType
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.lockWallet
import dev.pokegame.wallet.walletOf
import java.time.Clock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

private object ShinyUpgrades : Table("shiny_upgrades") {
    val userId = long("user_id")
    val upgradeId = varchar("upgrade_id", 32)
    val boughtAt = registerColumn("bought_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, upgradeId)
}

/**
 * Whether the user has bought that upgrade: what the rest of the server asks before applying its effect. Its figures
 * are in `ShinyCatalog`. Inside a transaction only.
 */
fun hasShinyUpgrade(userId: Long, upgradeId: String): Boolean = ShinyUpgrades
    .select(ShinyUpgrades.upgradeId)
    .where { (ShinyUpgrades.userId eq userId) and (ShinyUpgrades.upgradeId eq upgradeId) }
    .any()

/** The ids of the upgrades the user has bought. Inside a transaction only. */
fun shinyUpgradesOf(userId: Long): Set<String> = ShinyUpgrades
    .select(ShinyUpgrades.upgradeId)
    .where { ShinyUpgrades.userId eq userId }
    .map { it[ShinyUpgrades.upgradeId] }
    .toSet()

/**
 * The [figure] of that upgrade when the user has bought it, and null when not. Inside a transaction only.
 */
fun ShinyCatalog.boughtFigure(userId: Long, upgradeId: String, figure: String): Int? =
    if (hasShinyUpgrade(userId, upgradeId)) get(upgradeId).effect.getValue(figure).toInt() else null

/** Takes every upgrade away, for the reset of an account. Inside a transaction only. */
fun forgetShinyUpgrades(userId: Long) {
    ShinyUpgrades.deleteWhere { ShinyUpgrades.userId eq userId }
}

/** What a purchase came to. */
sealed interface BuyOutcome {
    data class Bought(val owned: Set<String>, val wallet: Money) : BuyOutcome

    data object NotAvailable : BuyOutcome

    data object AlreadyOwned : BuyOutcome

    data object NotEnoughTokens : BuyOutcome
}

/**
 * [onPurchase] runs around each purchase, in its transaction, for what has to be worked out with the rules of before:
 * it calls [grant] once.
 */
class ShinyShopRepository(
    private val database: Database,
    private val clock: Clock,
    private val settle: (Long) -> Unit = {},
    private val onPurchase: (userId: Long, upgradeId: String, grant: () -> Unit) -> Unit = { _, _, grant -> grant() },
) {
    /** What the user has bought and their balance. */
    suspend fun account(userId: Long): Pair<Set<String>, Money> = query {
        settle(userId)
        shinyUpgradesOf(userId) to walletOf(userId)
    }

    /** Whether the user has bought that upgrade, for a route outside any transaction */
    suspend fun owns(userId: Long, upgradeId: String): Boolean = query { hasShinyUpgrade(userId, upgradeId) }

    /**
     * Charges the tokens and saves the upgrade in one transaction. The wallet stays locked until it ends, so two
     * requests at once cannot both pay.
     */
    suspend fun buy(userId: Long, upgrade: ShinyUpgrade): BuyOutcome = query {
        if (!upgrade.available) return@query BuyOutcome.NotAvailable
        // The user before the wallet, as the farm and the mine lock them
        lockUser(userId)
        val money = lockWallet(userId)
        when {
            hasShinyUpgrade(userId, upgrade.id) -> BuyOutcome.AlreadyOwned
            money.shinyTokens < upgrade.price -> BuyOutcome.NotEnoughTokens
            else -> {
                onPurchase(userId, upgrade.id) {
                    changeWallet(userId, Currency.SHINY_TOKENS, upgrade.price.toLong(), give = false)
                    ShinyUpgrades.insert {
                        it[ShinyUpgrades.userId] = userId
                        it[upgradeId] = upgrade.id
                        it[boughtAt] = clock.instant()
                    }
                }
                BuyOutcome.Bought(shinyUpgradesOf(userId), walletOf(userId))
            }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
