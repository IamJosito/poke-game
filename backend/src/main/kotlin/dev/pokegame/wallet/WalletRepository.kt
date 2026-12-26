package dev.pokegame.wallet

import dev.pokegame.workshop.effectBonusOf
import dev.pokegame.admin.BatchResource
import dev.pokegame.admin.startingBatch
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.giveObject
import dev.pokegame.shop.activeBerryOf
import dev.pokegame.shop.addHoldings
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.java.javaUUID
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.util.UUID
import java.time.Clock
import java.time.Instant

private object Wallets : Table("wallets") {
    val userId = long("user_id")
    val pokedollars = long("pokedollars")
    val shinyTokens = integer("shiny_tokens")
}

private object FirstCaptureBonuses : Table("first_capture_bonuses") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
}

private object GuestWalletClaims : Table("guest_wallet_claims") {
    val walletId = javaUUID("wallet_id")
    val userId = long("user_id")
    val starterCopies = bool("starter_copies")
}

/** What happened when a visitor's wallet was added to an account. */
sealed interface ClaimResult {
    data class Claimed(val earned: Earnings, val balance: Money) : ClaimResult
    data object AlreadyClaimed : ClaimResult
}

/**
 * Adds [money] to the user's wallet, creating it at 0 first, and returns the new balance. What is
 * earned only adds up to [Limits]; what is spent (a negative amount) is always taken. It has to
 * run inside a transaction, so another repository can pay in the same one as its own change.
 */
fun addToWallet(userId: Long, money: Money): Money {
    if (money == Money()) {
        Wallets.insertIgnore { it[Wallets.userId] = userId }
        return balanceOf(userId)
    }
    val after = lockWallet(userId).plusCapped(money)
    setWallet(userId, after)
    return after
}

/** The currencies of a wallet, as the admin panel names them. */
enum class Currency(val id: String, val max: Long) {
    POKEDOLLARS("pokedollars", Limits.MAX_POKEDOLLARS),
    SHINY_TOKENS("shinyTokens", Limits.MAX_SHINY_TOKENS.toLong()),
    ;

    companion object {
        fun of(id: String): Currency? = entries.firstOrNull { it.id == id }
    }
}

/** How much of a change was really made, and how much there is after it. */
data class Applied(val applied: Long, val total: Long)

/**
 * Gives [quantity] of [currency] up to its limit, or takes it when [give] is false, never below 0.
 * Inside a transaction only.
 */
fun changeWallet(userId: Long, currency: Currency, quantity: Long, give: Boolean): Applied {
    val before = lockWallet(userId)
    val current = if (currency == Currency.POKEDOLLARS) before.pokedollars else before.shinyTokens.toLong()
    val total = if (give) addCapped(current, quantity, currency.max) else (current - quantity).coerceAtLeast(0)
    val after = when (currency) {
        Currency.POKEDOLLARS -> before.copy(pokedollars = total)
        Currency.SHINY_TOKENS -> before.copy(shinyTokens = total.toInt())
    }
    setWallet(userId, after)
    return Applied(if (give) total - current else current - total, total)
}

/** Leaves the wallet of the user at 0 of everything. Inside a transaction only. */
fun emptyWallet(userId: Long) {
    lockWallet(userId)
    setWallet(userId, Money())
}

private fun setWallet(userId: Long, money: Money) {
    Wallets.update({ Wallets.userId eq userId }) {
        it[pokedollars] = money.pokedollars
        it[shinyTokens] = money.shinyTokens
    }
}

/**
 * The balance of the user, with their wallet locked until the transaction ends, so a purchase
 * cannot spend the same money twice. Inside a transaction only.
 */
fun lockWallet(userId: Long): Money {
    Wallets.insertIgnore { it[Wallets.userId] = userId }
    return Wallets
        .select(Wallets.pokedollars, Wallets.shinyTokens)
        .where { Wallets.userId eq userId }
        .forUpdate()
        .single()
        .let { Money(it[Wallets.pokedollars], it[Wallets.shinyTokens]) }
}

private fun balanceOf(userId: Long): Money = Wallets
    .select(Wallets.pokedollars, Wallets.shinyTokens)
    .where { Wallets.userId eq userId }
    .singleOrNull()
    ?.let { Money(it[Wallets.pokedollars], it[Wallets.shinyTokens]) }
    ?: Money()

/**
 * Pays a story capture. The bonus of the first capture of a species is paid only when its row
 * could be added, so it never comes twice, not even after releasing every copy. The berry the
 * user has working at [now], as the server keeps it, can make it pay more. Inside a transaction only.
 */
fun payStoryCapture(
    userId: Long,
    pokemonId: Int,
    shiny: Boolean,
    now: Instant,
    ball: String? = null,
): Pair<Earnings, Money> {
    val first = FirstCaptureBonuses.insertIgnore {
        it[FirstCaptureBonuses.userId] = userId
        it[FirstCaptureBonuses.pokemonId] = pokemonId
    }.insertedCount > 0
    val berry = activeBerryOf(userId, now)?.berry
    val base = Rewards.storyCapture(pokemonId, shiny, first, berry)
    val earnings = base.withEffectBonus(effectBonusOf(userId, ball, base.total.pokedollars))
    return earnings to addToWallet(userId, earnings.total)
}

/**
 * Whether the user gets the Pokémon of the starting batch of that wallet, which follow its items and
 * money: null while the wallet is not claimed. Inside a transaction only.
 */
fun starterCopiesOwed(userId: Long, walletId: UUID): Boolean? = GuestWalletClaims
    .select(GuestWalletClaims.userId, GuestWalletClaims.starterCopies)
    .where { GuestWalletClaims.walletId eq walletId }
    .singleOrNull()
    ?.let { it[GuestWalletClaims.userId] == userId && it[GuestWalletClaims.starterCopies] }

/** The balance of the user, 0 of each when they never earned anything. Inside a transaction only. */
fun walletOf(userId: Long): Money = balanceOf(userId)

/**
 * Every balance change happens here, on the server, from what happened in the game. [clock] says
 * whether a berry still works.
 */
class WalletRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    /** 0 of each for a user who never earned anything. */
    suspend fun balance(userId: Long): Money = query { balanceOf(userId) }

    /** Pays [earnings] and returns the new balance. */
    suspend fun credit(userId: Long, earnings: Earnings): Money = query { addToWallet(userId, earnings.total) }

    /**
     * Adds what a visitor earned before having an account, once per guest wallet. The first capture
     * bonuses of species the user had already been paid for are taken off, so the bonus is still
     * paid once per species and user. For a user who already got the starting batch, the one the
     * wallet got is taken off too, so logging out and importing does not give it again.
     */
    suspend fun claimGuestWallet(userId: Long, wallet: GuestWallet): ClaimResult = query {
        // Locked before anything else, so the starting batch is not being given meanwhile
        val given = Users.select(Users.starterPackGiven).where { Users.id eq userId }.forUpdate()
            .single()[Users.starterPackGiven]
        val claimed = GuestWalletClaims.insertIgnore {
            it[walletId] = wallet.id
            it[GuestWalletClaims.userId] = userId
            it[starterCopies] = wallet.starterGiven && !given
        }.insertedCount > 0
        if (!claimed) {
            return@query ClaimResult.AlreadyClaimed
        }

        val repeated = if (wallet.bonusSpecies.isEmpty()) {
            0
        } else {
            FirstCaptureBonuses
                .select(FirstCaptureBonuses.pokemonId)
                .where {
                    (FirstCaptureBonuses.userId eq userId) and
                        (FirstCaptureBonuses.pokemonId inList wallet.bonusSpecies)
                }
                .count()
                .toInt()
        }
        FirstCaptureBonuses.batchInsert(wallet.bonusSpecies, ignore = true, shouldReturnGeneratedValues = false) {
            this[FirstCaptureBonuses.userId] = userId
            this[FirstCaptureBonuses.pokemonId] = it
        }

        val twice = if (given && wallet.starterGiven) startingBatch() else emptyList()
        val twiceItems = twice.filterIsInstance<BatchResource.Item>().associate { it.itemId to it.quantity.toInt() }
        val twiceMoney = twice.filterIsInstance<BatchResource.Money>().associate { it.currency to it.quantity }
        val items = wallet.items.mapValues { (id, quantity) -> (quantity - (twiceItems[id] ?: 0)).coerceAtLeast(0) }
        addHoldings(userId, items, wallet.cosmetics, wallet.starterGiven, wallet.activeBerry, clock.instant())
        if (wallet.starterGiven && !given) {
            // What the wallet could not keep of the starting batch
            startingBatch().filterIsInstance<BatchResource.Item>()
                .filter { HeldItemCatalog.isObject(it.itemId) }
                .forEach { giveObject(userId, it.itemId) }
        }
        val pokedollars = (
            wallet.money.pokedollars - (twiceMoney[Currency.POKEDOLLARS] ?: 0) -
                repeated * RewardConfig.FIRST_CAPTURE_BONUS
            ).coerceAtLeast(0)
        val shinyTokens = (wallet.money.shinyTokens - (twiceMoney[Currency.SHINY_TOKENS] ?: 0).toInt())
            .coerceAtLeast(0)
        val before = lockWallet(userId)
        val after = addToWallet(userId, Money(pokedollars, shinyTokens))
        // Only what fit below the limits was added
        val earned = Money(after.pokedollars - before.pokedollars, after.shinyTokens - before.shinyTokens)
        ClaimResult.Claimed(Earnings(earned), after)
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
