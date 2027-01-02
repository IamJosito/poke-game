package dev.pokegame.wallet

import dev.pokegame.workshop.effectBonusOf
import dev.pokegame.shop.activeBerriesOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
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
 * Pays a capture, with the minigames or in a battle. The bonus of the first capture of a species is paid only when its row
 * could be added, so it never comes twice, not even after releasing every copy. The berry the
 * user has working at [now], as the server keeps it, and the throw effect of the [ball] it was caught
 * with can make it pay more. Inside a transaction only.
 */
fun payCapture(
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
    val berry = activeBerriesOf(userId, now).map { it.berry }.firstOrNull { it.effect == BerryEffect.MORE_MONEY }
    val base = Rewards.storyCapture(pokemonId, shiny, first, berry)
    val earnings = base.withEffectBonus(effectBonusOf(userId, ball, base.total.pokedollars))
    return earnings to addToWallet(userId, earnings.total)
}

/** The balance of the user, 0 of each when they never earned anything. Inside a transaction only. */
fun walletOf(userId: Long): Money = balanceOf(userId)

/** Every balance change happens here, on the server, from what happened in the game. */
class WalletRepository(private val database: Database, private val settle: (Long) -> Unit = {}) {
    /**
     * 0 of each for a user who never earned anything. [settle] runs first, in the same transaction, to pay what the
     * user has earned and not been given yet.
     */
    suspend fun balance(userId: Long): Money = query {
        settle(userId)
        balanceOf(userId)
    }

    /** Pays [earnings] and returns the new balance. */
    suspend fun credit(userId: Long, earnings: Earnings): Money = query { addToWallet(userId, earnings.total) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
