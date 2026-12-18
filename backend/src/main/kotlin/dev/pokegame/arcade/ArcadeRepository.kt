package dev.pokegame.arcade

import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.arcadePoints
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.resetStoryStreak
import dev.pokegame.users.Users
import dev.pokegame.users.catchesAlwaysShiny
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.Rewards
import dev.pokegame.wallet.addToWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.IntegerColumnType
import org.jetbrains.exposed.v1.core.JoinType
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.core.CustomFunction
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object ArcadeScores : Table("arcade_scores") {
    val userId = long("user_id")
    val captures = integer("captures")
    val streak = integer("streak")
    val bestStreak = integer("best_streak")
    val gameCaptures = integer("game_captures")
}

/** What the user has done in the arcade so far. */
data class ArcadeScore(val captures: Int, val streak: Int, val bestStreak: Int)

/** An arcade event: the score after it, what it paid and the balance after it. */
data class ArcadeResult(
    val score: ArcadeScore?,
    val earned: Earnings,
    val balance: Money,
    /** Reputation a capture gave, and where it leaves the user; null for escapes and exits */
    val reputationGained: Int? = null,
    val reputation: ReputationState? = null,
)

/** A place in the ranking: only what is public about the trainer, never ids or hashes. */
data class RankedTrainer(
    val rank: Int,
    val username: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    val captures: Int,
    val bestStreak: Int,
)

class ArcadeRepository(private val database: Database) {
    /**
     * Counts one more capture, and one more in the streak, and pays it at once. An admin with
     * "always shiny" on is paid the same, but the capture counts for neither the captures nor the
     * streak, so the ranking stays as it was.
     */
    suspend fun registerCapture(userId: Long, rarity: Rarity = Rarity.COMMON): ArcadeResult = query {
        val counts = !catchesAlwaysShiny(userId)
        // Playing the arcade ends the streak of the story mode
        resetStoryStreak(userId)
        ArcadeScores.insertIgnore { it[ArcadeScores.userId] = userId }
        ArcadeScores.update({ ArcadeScores.userId eq userId }) {
            if (counts) {
                it[captures] = captures + 1
                it[streak] = streak + 1
                // In an UPDATE the columns on the right are the ones before the change
                it[bestStreak] = CustomFunction<Int>("GREATEST", IntegerColumnType(), bestStreak, streak + 1)
            }
            it[gameCaptures] = gameCaptures + 1
        }
        val nth = ArcadeScores.select(ArcadeScores.gameCaptures)
            .where { ArcadeScores.userId eq userId }
            .single()[ArcadeScores.gameCaptures]
        val earned = Rewards.arcadeCapture(nth)
        val score = scoreOf(userId)
        // The points count with the arcade streak after this capture
        val gained = arcadePoints(rarity, score?.streak ?: 0)
        val reputation = awardReputation(userId, gained)
        ArcadeResult(score, earned, addToWallet(userId, earned.total), gained, reputation)
    }

    /**
     * A Pokémon got away: the streak starts again and the game ends, so the next one pays from
     * its first capture. Nothing to count for who never captured one.
     */
    suspend fun registerEscape(userId: Long): ArcadeResult = query {
        ArcadeScores.update({ ArcadeScores.userId eq userId }) {
            it[streak] = 0
            it[gameCaptures] = 0
        }
        ArcadeResult(scoreOf(userId), Earnings.NONE, addToWallet(userId, Money()))
    }

    /** The player left the game, so the next one pays from its first capture and the streak is lost. */
    suspend fun finishGame(userId: Long): ArcadeResult = query {
        ArcadeScores.update({ ArcadeScores.userId eq userId }) {
            it[streak] = 0
            it[gameCaptures] = 0
        }
        ArcadeResult(scoreOf(userId), Earnings.NONE, addToWallet(userId, Money()))
    }

    /**
     * The first [limit] places, most captures first and best streak on a tie. With [among] only
     * those users compete, which is where a ranking among friends would plug in.
     */
    suspend fun top(limit: Int, among: Collection<Long>? = null): List<RankedTrainer> = query {
        ranked()
            .where { within(among) }
            .orderBy(
                ArcadeScores.captures to SortOrder.DESC,
                ArcadeScores.bestStreak to SortOrder.DESC,
                ArcadeScores.userId to SortOrder.ASC,
            )
            .limit(limit)
            .mapIndexed { index, row -> row.toTrainer(index + 1) }
    }

    /** Where the user stands, or null while they have no capture (or are not in [among]). */
    suspend fun standing(userId: Long, among: Collection<Long>? = null): RankedTrainer? = query {
        val mine = scoreOf(userId)
        if (mine == null || mine.captures == 0 || (among != null && userId !in among)) {
            return@query null
        }
        val sameCaptures = ArcadeScores.captures eq mine.captures
        val ahead = ArcadeScores.select(ArcadeScores.userId)
            .where {
                within(among) and (
                    (ArcadeScores.captures greater mine.captures) or
                        (sameCaptures and (ArcadeScores.bestStreak greater mine.bestStreak)) or
                        (
                            sameCaptures and
                                (ArcadeScores.bestStreak eq mine.bestStreak) and
                                (ArcadeScores.userId less userId)
                            )
                    )
            }
            .count()
        ranked().where { ArcadeScores.userId eq userId }.single().toTrainer(ahead.toInt() + 1)
    }

    private fun within(among: Collection<Long>?): Op<Boolean> =
        // A row without captures, as an admin catching "always shiny" leaves, is not in the ranking
        (ArcadeScores.captures greater 0) and (among?.let { ArcadeScores.userId inList it } ?: Op.TRUE)

    private fun ranked() = ArcadeScores
        .join(Users, JoinType.INNER, ArcadeScores.userId, Users.id)
        .select(
            Users.username,
            Users.trainerSprite,
            Users.cardStyle,
            ArcadeScores.captures,
            ArcadeScores.bestStreak,
        )

    private fun ResultRow.toTrainer(rank: Int) = RankedTrainer(
        rank = rank,
        username = this[Users.username],
        trainerSprite = this[Users.trainerSprite],
        cardStyle = this[Users.cardStyle],
        captures = this[ArcadeScores.captures],
        bestStreak = this[ArcadeScores.bestStreak],
    )

    private fun scoreOf(userId: Long): ArcadeScore? = ArcadeScores
        .select(ArcadeScores.captures, ArcadeScores.streak, ArcadeScores.bestStreak)
        .where { ArcadeScores.userId eq userId }
        .singleOrNull()
        ?.let { ArcadeScore(it[ArcadeScores.captures], it[ArcadeScores.streak], it[ArcadeScores.bestStreak]) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
