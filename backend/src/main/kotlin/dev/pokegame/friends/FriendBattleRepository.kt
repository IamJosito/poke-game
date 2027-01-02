package dev.pokegame.friends

import dev.pokegame.camp.trainCamp
import dev.pokegame.camp.CampGrowth
import dev.pokegame.battle.SideId
import dev.pokegame.battle.BattleState
import dev.pokegame.battle.ExperienceUpgrades
import dev.pokegame.captures.CopyGrowth
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.addBattleExperience
import dev.pokegame.captures.giveShed
import dev.pokegame.captures.teamCopies
import dev.pokegame.database.InstantColumnType
import dev.pokegame.daycare.advanceDaycare
import dev.pokegame.items.GlobalItem
import dev.pokegame.items.enabledGlobalItems
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.battleBoost
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.earnedReputation
import dev.pokegame.reputation.reputationOf
import dev.pokegame.shinyshop.experienceUpgradesOf
import dev.pokegame.shinyshop.fameOf
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import java.time.Clock
import java.time.Instant
import kotlin.random.Random
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.count
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/**
 * What beating a friend gives, the same in both modes and without a limit. The best story battle,
 * against a team of level 100, gives 128 of money and 35 of reputation.
 */
object FriendBattleRewards {
    const val MONEY = 150
    const val REPUTATION = 40
}

/** How many of the latest battles the history tells. */
const val LATEST_BATTLES = 20

/** How long the copies stay held without a turn: longer than any of them lasts. */
private val HOLD = 5.minutes

private object FriendBattles : Table("friend_battles") {
    val id = long("id").autoIncrement()
    val room = varchar("room", 36)
    val mode = varchar("mode", 8)
    val winnerId = long("winner_id")
    val loserId = long("loser_id")
    val forfeit = bool("forfeit")
    val endedAt = registerColumn("ended_at", InstantColumnType())

    override val primaryKey = PrimaryKey(id)
}

private object FriendBattleCopies : Table("friend_battle_copies") {
    val room = varchar("room", 36)
    val copyId = long("copy_id")
    val userId = long("user_id")
    val heldUntil = registerColumn("held_until", InstantColumnType())

    override val primaryKey = PrimaryKey(room, copyId)
}

/** The copies of the user that are fighting a friend. Inside a transaction only. */
internal fun fightingCopiesOf(userId: Long): Set<Long> = FriendBattleCopies
    .select(FriendBattleCopies.copyId)
    .where { (FriendBattleCopies.userId eq userId) and (FriendBattleCopies.heldUntil greater Instant.now()) }
    .mapTo(mutableSetOf()) { it[FriendBattleCopies.copyId] }

/** What a battle left in a copy: the experience it [gained], and what it evolved into, if it did. */
data class CopyProgress(val copyId: Long, val gained: Int, val from: Int, val to: Int, val ability: String)

/** How a battle ended. [progress] is what the copies of each one got, only in a normal one. */
data class EndedBattle(
    val room: String,
    val mode: FriendBattleMode,
    val winnerId: Long,
    val loserId: Long,
    /** Whether the loser gave it up or did not come back */
    val forfeit: Boolean,
    val progress: Map<Long, List<CopyProgress>>,
    /** The winner fought with an Amulet Coin, so they get twice the money */
    val doubled: Boolean = false,
    /** What the Camp of each one is trained with; null when nothing of it is to be given */
    val camp: CampBattle? = null,
)

/** The battle as it ended, and the side and the copies that fought it of each user */
data class CampBattle(
    val last: BattleState,
    val sides: Map<Long, Pair<SideId, List<Long>>>,
    val random: Random,
)

data class Tally(val wins: Int, val losses: Int)

/** What a battle gave one of the two, as it was saved. [against] counts this one too. */
data class BattleGains(
    val money: Int,
    val reputation: Int,
    val balance: Money,
    val standing: ReputationState,
    val copies: List<CopyGrowth>,
    val against: Tally,
    /** Only of who won a battle that was fought to the end */
    val boost: ReputationBoost?,
    /** What those of the Camp got */
    val camp: List<CampGrowth> = emptyList(),
)

/** A battle that was fought. [forfeit] says that the loser did not go on to the end. */
data class PastBattle(val mode: FriendBattleMode, val won: Boolean, val forfeit: Boolean, val endedAt: Instant)

/** The battles of a user against a friend. [latest] goes from the last one back. */
data class BattleHistory(val byMode: Map<FriendBattleMode, Tally>, val latest: List<PastBattle>) {
    val total get() = Tally(byMode.values.sumOf { it.wins }, byMode.values.sumOf { it.losses })
}

/**
 * What the battles between friends leave: the copies held while they fight, what the end gives and
 * the history. [clock] dates them.
 */
class FriendBattleRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
    private val shop: ShinyCatalog = ShinyCatalog.load(),
) {
    /**
     * Holds the team of both for the battle of [room], and answers them as they are now. From here
     * on, and until the battle ends, they cannot be sent, released nor trained.
     */
    suspend fun hold(room: String, userId: Long, otherId: Long): Map<Long, List<PokemonCopy>> = query {
        lockUsers(userId, otherId)
        val teams = listOf(userId, otherId).associateWith { teamCopies(it) }
        val held = teams.flatMap { (owner, copies) -> copies.map { owner to it.id } }
        val until = holdEnd()
        FriendBattleCopies.batchInsert(held, shouldReturnGeneratedValues = false) { (owner, copyId) ->
            this[FriendBattleCopies.room] = room
            this[FriendBattleCopies.copyId] = copyId
            this[FriendBattleCopies.userId] = owner
            this[FriendBattleCopies.heldUntil] = until
        }
        teams
    }

    /** The global items each of the two takes into the battle that starts now */
    suspend fun globalItems(userId: Long, otherId: Long): Map<Long, Set<GlobalItem>> = query {
        listOf(userId, otherId).associateWith { enabledGlobalItems(it) }
    }

    /** What the upgrades of each of the two change in the experience of the battle that starts now */
    suspend fun experienceUpgrades(userId: Long, otherId: Long): Map<Long, ExperienceUpgrades> = query {
        listOf(userId, otherId).associateWith { shop.experienceUpgradesOf(it) }
    }

    /** The battle goes on, so its copies are still held. */
    suspend fun keepHolding(room: String): Unit = query {
        FriendBattleCopies.update({ FriendBattleCopies.room eq room }) { it[heldUntil] = holdEnd() }
    }

    suspend fun free(room: String): Unit = query { release(room) }

    /**
     * Saves everything a battle leaves, or nothing of it: who won, the rewards, what the copies
     * got, and that they are free. It fails for a battle that was saved already. Answers what each
     * one got.
     */
    suspend fun finish(battle: EndedBattle): Map<Long, BattleGains> = query {
        lockUsers(battle.winnerId, battle.loserId)
        FriendBattles.insert {
            it[room] = battle.room
            it[mode] = battle.mode.id
            it[winnerId] = battle.winnerId
            it[loserId] = battle.loserId
            it[forfeit] = battle.forfeit
            it[endedAt] = clock.instant()
        }
        release(battle.room)
        mapOf(battle.winnerId to battle.loserId, battle.loserId to battle.winnerId).mapValues { (userId, friendId) ->
            val won = userId == battle.winnerId
            val money = if (won) FriendBattleRewards.MONEY * (if (battle.doubled) 2 else 1) else 0
            // With the streak against trainers, which it neither adds to nor ends; one given up is not multiplied,
            // or two could do it over and over
            val boost = if (won && !battle.forfeit) battleBoost(battleStreakOf(userId)) else null
            val reputation = if (won) earnedReputation(
                FriendBattleRewards.REPUTATION, boost, bonusPercent = shop.fameOf(userId),
            ) else 0
            if (won) advanceDaycare(userId, random, shop)
            BattleGains(
                money,
                reputation,
                addToWallet(userId, Money(money.toLong())),
                if (won) awardReputation(userId, reputation) else reputationOf(userId),
                battle.progress[userId].orEmpty().mapNotNull {
                    addBattleExperience(userId, it.copyId, it.gained, it.from, it.to, it.ability)?.run {
                        copy(shed = evolvedFrom?.let { from -> giveShed(userId, copyId, from) })
                    }
                },
                historyOf(userId, friendId).total,
                boost,
                battle.camp?.let {
                    val (side, fighting) = it.sides.getValue(userId)
                    shop.trainCamp(userId, it.last, side, fighting, !won, it.random, clock.instant())
                }.orEmpty(),
            )
        }
    }

    /** The battles of [userId] against [friendId], or null when they are not friends. */
    suspend fun history(userId: Long, friendId: Long): BattleHistory? = query {
        if (areFriends(userId, friendId)) historyOf(userId, friendId) else null
    }

    private fun historyOf(userId: Long, friendId: Long): BattleHistory {
        val between = wonBy(userId, friendId) or wonBy(friendId, userId)
        val total = FriendBattles.id.count()
        val counts = FriendBattles
            .select(FriendBattles.mode, FriendBattles.winnerId, total)
            .where { between }
            .groupBy(FriendBattles.mode, FriendBattles.winnerId)
            .associate { (it[FriendBattles.mode] to it[FriendBattles.winnerId]) to it[total].toInt() }
        val latest = FriendBattles
            .selectAll()
            .where { between }
            .orderBy(FriendBattles.endedAt to SortOrder.DESC, FriendBattles.id to SortOrder.DESC)
            .limit(LATEST_BATTLES)
            .map {
                PastBattle(
                    FriendBattleMode.entries.first { mode -> mode.id == it[FriendBattles.mode] },
                    it[FriendBattles.winnerId] == userId,
                    it[FriendBattles.forfeit],
                    it[FriendBattles.endedAt],
                )
            }
        return BattleHistory(
            FriendBattleMode.entries.associateWith {
                Tally(counts[it.id to userId] ?: 0, counts[it.id to friendId] ?: 0)
            },
            latest,
        )
    }

    private fun wonBy(winner: Long, loser: Long): Op<Boolean> =
        (FriendBattles.winnerId eq winner) and (FriendBattles.loserId eq loser)

    private fun release(room: String) {
        FriendBattleCopies.deleteWhere { FriendBattleCopies.room eq room }
    }

    private fun holdEnd(): Instant = Instant.now() + HOLD.toJavaDuration()

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
