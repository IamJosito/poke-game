package dev.pokegame.reputation

import dev.pokegame.captures.addRewardCopies
import dev.pokegame.captures.freePositions
import dev.pokegame.captures.newPokemon
import dev.pokegame.database.InstantColumnType
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemGain
import dev.pokegame.items.REPEATED_RARE_PAY
import dev.pokegame.items.gainItem
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.prices.PriceList
import dev.pokegame.shop.changeItem
import dev.pokegame.users.Users
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert
import java.time.Clock
import kotlin.random.Random

private object RewardClaims : Table("reputation_reward_claims") {
    val userId = long("user_id")
    val level = integer("level")
    val claimedAt = registerColumn("claimed_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, level)
}

private object RareChoices : Table("reputation_rare_choices") {
    val userId = long("user_id")
    val level = integer("level")
    val optionIds = text("options")
    val chosenItem = varchar("chosen_item", 32).nullable()
    val settledAt = registerColumn("settled_at", InstantColumnType()).nullable()
    override val primaryKey = PrimaryKey(userId, level)
}

/** The rare item to choose at a level already reached. No [options] left means that it pays money instead. */
data class RareChoice(val settled: Boolean, val options: List<String>)

/**
 * Where a user stands with the rewards: their reputation, what they claimed, the room in their Boxes
 * and the rare item of each level they reached that has one.
 */
data class RewardProgress(
    val level: Int,
    val claimed: Set<Int>,
    val freeSlots: Int,
    val choices: Map<Int, RareChoice>,
) {
    /** How many reached levels have something left to claim */
    val pending: Int get() = (1..level).count { it !in claimed || choices[it]?.settled == false }
}

/** What happened when a reward was claimed. Nothing changes unless it is [Claimed]. */
sealed interface ClaimRewardResult {
    data class Claimed(val progress: RewardProgress, val balance: Money) : ClaimRewardResult
    data object NotReached : ClaimRewardResult
    data object AlreadyClaimed : ClaimRewardResult
    data object BoxesFull : ClaimRewardResult
}

/** What happened when a rare item was chosen. Nothing is given unless it is [Chosen]. */
sealed interface ChooseRareResult {
    /** [gain] is null when the user had every rare item, which paid [money] */
    data class Chosen(
        val gain: ItemGain?,
        val money: Long?,
        val progress: RewardProgress,
        val balance: Money,
    ) : ChooseRareResult
    data object NotAnOption : ChooseRareResult
    data object NotReached : ChooseRareResult
    data object AlreadyChosen : ChooseRareResult
}

/**
 * The rewards each user claimed. [clock] says when, and [random] how the Pokémon given turn out and
 * which rare items there are to choose from.
 */
class ReputationRewardRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
) {
    suspend fun progress(userId: Long): RewardProgress = query {
        // Held so that the options are not picked twice, nor an item won meanwhile
        lockUser(userId)
        progressOf(userId)
    }

    /** Gives the whole [reward] of its level, once, however many requests ask for it. */
    suspend fun claim(userId: Long, reward: RewardLevel): ClaimRewardResult = query {
        // Held until the commit, so a second request waits and then finds the claim
        lockUser(userId)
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
        ClaimRewardResult.Claimed(progressOf(userId), lockWallet(userId))
    }

    /**
     * Gives the rare item [itemId] of [level], one of the options kept for it, once however many
     * requests ask for it. With every rare item already owned there are no options, so [itemId] is
     * null and it pays money.
     */
    suspend fun choose(userId: Long, level: Int, itemId: String?, prices: PriceList): ChooseRareResult = query {
        lockUser(userId)
        if (level > reputationOf(userId).level) return@query ChooseRareResult.NotReached
        val choice = choiceOf(userId, level)
        if (choice.settled) return@query ChooseRareResult.AlreadyChosen
        if (if (choice.options.isEmpty()) itemId != null else itemId !in choice.options) {
            return@query ChooseRareResult.NotAnOption
        }

        RareChoices.update({ (RareChoices.userId eq userId) and (RareChoices.level eq level) }) {
            it[chosenItem] = itemId
            it[settledAt] = clock.instant()
        }
        val gain = itemId?.let { gainItem(userId, it, prices) }
        val money = when (gain) {
            null -> changeWallet(userId, Currency.POKEDOLLARS, REPEATED_RARE_PAY, true).applied
            else -> gain.money
        }
        ChooseRareResult.Chosen(gain, money, progressOf(userId), lockWallet(userId))
    }

    private fun lockUser(userId: Long) {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
    }

    /** Inside the lock of the user only, as it may pick options. */
    private fun progressOf(userId: Long): RewardProgress {
        val level = reputationOf(userId).level
        val choices = ReputationConfig.RARE_CHOICE_LEVELS.filter { it <= level }.associateWith { choiceOf(userId, it) }
        return RewardProgress(level, claimedBy(userId), freePositions(userId).size, choices)
    }

    /**
     * The rare item to choose at that level. The options are kept from the first time they are asked
     * for; the ones the user won since give their place to others.
     */
    private fun choiceOf(userId: Long, level: Int): RareChoice {
        val row = RareChoices
            .select(RareChoices.optionIds, RareChoices.settledAt)
            .where { (RareChoices.userId eq userId) and (RareChoices.level eq level) }
            .singleOrNull()
        if (row?.get(RareChoices.settledAt) != null) return RareChoice(settled = true, emptyList())

        val kept = row?.get(RareChoices.optionIds)?.split(',')?.filter { it.isNotEmpty() }
        val missing = HeldItemCatalog.RARE_IDS - ownedObjectsOf(userId)
        val others = ArrayDeque((missing - kept.orEmpty().toSet()).shuffled(random))
        val options = kept.orEmpty().mapNotNull { if (it in missing) it else others.removeFirstOrNull() }.toMutableList()
        while (options.size < ReputationConfig.RARE_OPTIONS && others.isNotEmpty()) options += others.removeFirst()
        if (options != kept) {
            RareChoices.upsert {
                it[RareChoices.userId] = userId
                it[RareChoices.level] = level
                it[RareChoices.optionIds] = options.joinToString(",")
            }
        }
        return RareChoice(settled = false, options)
    }

    private fun claimedBy(userId: Long): Set<Int> = RewardClaims
        .select(RewardClaims.level)
        .where { RewardClaims.userId eq userId }
        .mapTo(mutableSetOf()) { it[RewardClaims.level] }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
