package dev.pokegame.wallet

import dev.pokegame.shop.activeBerryOf
import dev.pokegame.shop.addHoldings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.java.javaUUID
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock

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
}

/** What happened when a visitor's wallet was added to an account. */
sealed interface ClaimResult {
    data class Claimed(val earned: Earnings, val balance: Money) : ClaimResult
    data object AlreadyClaimed : ClaimResult
}

/**
 * Adds [money] to the user's wallet, creating it at 0 first, and returns the new balance. It has
 * to run inside a transaction, so another repository can pay in the same one as its own change.
 */
fun addToWallet(userId: Long, money: Money): Money {
    Wallets.insertIgnore { it[Wallets.userId] = userId }
    if (money != Money()) {
        Wallets.update({ Wallets.userId eq userId }) {
            it[pokedollars] = pokedollars + money.pokedollars
            it[shinyTokens] = shinyTokens + money.shinyTokens
        }
    }
    return balanceOf(userId)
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
 * Every balance change happens here, on the server, from what happened in the game. [clock] says
 * whether a berry still works.
 */
class WalletRepository(private val database: Database, private val clock: Clock = Clock.systemUTC()) {
    /** 0 of each for a user who never earned anything. */
    suspend fun balance(userId: Long): Money = query { balanceOf(userId) }

    /** Pays [earnings] and returns the new balance. */
    suspend fun credit(userId: Long, earnings: Earnings): Money = query { addToWallet(userId, earnings.total) }

    /**
     * Pays a story capture. The bonus of the first capture of a species is paid only when its row
     * could be added, so it never comes twice, not even after releasing every copy. The berry the
     * user has working right now, as the server keeps it, can make it pay more.
     */
    suspend fun payStoryCapture(userId: Long, pokemonId: Int, shiny: Boolean): Pair<Earnings, Money> = query {
        val first = FirstCaptureBonuses.insertIgnore {
            it[FirstCaptureBonuses.userId] = userId
            it[FirstCaptureBonuses.pokemonId] = pokemonId
        }.insertedCount > 0
        val berry = activeBerryOf(userId, clock.instant())?.berry
        val earnings = Rewards.storyCapture(pokemonId, shiny, first, berry)
        earnings to addToWallet(userId, earnings.total)
    }

    /**
     * Adds what a visitor earned before having an account, once per guest wallet. The first capture
     * bonuses of species the user had already been paid for are taken off, so the bonus is still
     * paid once per species and user.
     */
    suspend fun claimGuestWallet(userId: Long, wallet: GuestWallet): ClaimResult = query {
        val claimed = GuestWalletClaims.insertIgnore {
            it[walletId] = wallet.id
            it[GuestWalletClaims.userId] = userId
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

        addHoldings(userId, wallet.items, wallet.cosmetics, wallet.starterGiven, wallet.activeBerry, clock.instant())
        val pokedollars = (wallet.money.pokedollars - repeated * RewardConfig.FIRST_CAPTURE_BONUS).coerceAtLeast(0)
        val earned = Money(pokedollars, wallet.money.shinyTokens)
        ClaimResult.Claimed(Earnings(earned), addToWallet(userId, earned))
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
