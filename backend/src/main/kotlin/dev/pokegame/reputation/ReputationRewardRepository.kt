package dev.pokegame.reputation

import dev.pokegame.captures.addRewardCopies
import dev.pokegame.captures.freePositions
import dev.pokegame.captures.newPokemon
import dev.pokegame.database.InstantColumnType
import dev.pokegame.shop.changeItem
import dev.pokegame.users.Users
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Clock
import kotlin.random.Random

private object RewardClaims : Table("reputation_reward_claims") {
    val userId = long("user_id")
    val level = integer("level")
    val claimedAt = registerColumn("claimed_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, level)
}

/** Where a user stands with the rewards: their reputation, what they claimed and the room in their Boxes. */
data class RewardProgress(val level: Int, val claimed: Set<Int>, val freeSlots: Int) {
    /** How many reached rewards wait to be claimed */
    val pending: Int get() = level - claimed.count { it <= level }
}

/** What happened when a reward was claimed. Nothing changes unless it is [Claimed]. */
sealed interface ClaimRewardResult {
    data class Claimed(val pending: Int, val balance: Money) : ClaimRewardResult
    data object NotReached : ClaimRewardResult
    data object AlreadyClaimed : ClaimRewardResult
    data object BoxesFull : ClaimRewardResult
}

/** The rewards each user claimed. [clock] says when, and [random] how the Pokémon given turn out. */
class ReputationRewardRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
) {
    suspend fun progress(userId: Long): RewardProgress = query {
        RewardProgress(reputationOf(userId).level, claimedBy(userId), freePositions(userId).size)
    }

    /** Gives the whole [reward] of its level, once, however many requests ask for it. */
    suspend fun claim(userId: Long, reward: RewardLevel): ClaimRewardResult = query {
        // Held until the commit, so a second request waits and then finds the claim
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
        val level = reputationOf(userId).level
        val claimed = claimedBy(userId)
        if (reward.level > level) return@query ClaimRewardResult.NotReached
        if (reward.level in claimed) return@query ClaimRewardResult.AlreadyClaimed
        val total = reward.total
        if (total.pokemon.size > freePositions(userId).size) return@query ClaimRewardResult.BoxesFull

        RewardClaims.insert {
            it[RewardClaims.userId] = userId
            it[RewardClaims.level] = reward.level
            it[claimedAt] = clock.instant()
        }
        // The wallet is what guards the inventory against a purchase made meanwhile
        lockWallet(userId)
        total.items.forEach { changeItem(userId, it.id, it.quantity, true) }
        if (total.money > 0) changeWallet(userId, Currency.POKEDOLLARS, total.money, true)
        if (total.shinyTokens > 0) changeWallet(userId, Currency.SHINY_TOKENS, total.shinyTokens.toLong(), true)
        if (total.pokemon.isNotEmpty()) {
            addRewardCopies(userId, total.pokemon.map { newPokemon(it.id, it.shiny, it.level, random) })
        }
        ClaimRewardResult.Claimed(RewardProgress(level, claimed + reward.level, 0).pending, lockWallet(userId))
    }

    private fun claimedBy(userId: Long): Set<Int> = RewardClaims
        .select(RewardClaims.level)
        .where { RewardClaims.userId eq userId }
        .mapTo(mutableSetOf()) { it[RewardClaims.level] }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
