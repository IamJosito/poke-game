package dev.pokegame.arcade

import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.fameOf
import dev.pokegame.workshop.effectBonusOf
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.arcadePoints
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.captureBoost
import dev.pokegame.reputation.resetStoryStreak
import dev.pokegame.users.Users
import dev.pokegame.users.catchesAlwaysShiny
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.RewardConfig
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
import org.jetbrains.exposed.v1.jdbc.insert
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
    val game = varchar("game", 16).nullable()
    val gameNewRecord = bool("game_new_record")
}

private object ArcadeGameScores : Table("arcade_game_scores") {
    val userId = long("user_id")
    val game = varchar("game", 16)
    val bestStreak = integer("best_streak")
}

/** The minigames of the arcade, each with its own record and ranking. */
enum class ArcadeGame {
    CIRCLE,
    MEMORY,
    REFLEX,
    BATTLE,
    ;

    val id = name.lowercase()

    companion object {
        fun of(id: String?): ArcadeGame? = entries.find { it.id == id }
    }
}

/**
 * A series of arcade battles ended with [wins] won in a row: it is the record of the user in the
 * battle ranking if it beats the one there was. Inside a transaction only.
 */
fun saveBattleRun(userId: Long, wins: Int) {
    val game = ArcadeGame.BATTLE.id
    if (wins <= 0) {
        return
    }
    val best = ArcadeGameScores.select(ArcadeGameScores.bestStreak)
        .where { (ArcadeGameScores.userId eq userId) and (ArcadeGameScores.game eq game) }
        .singleOrNull()?.get(ArcadeGameScores.bestStreak)
    when {
        best == null -> ArcadeGameScores.insert {
            it[ArcadeGameScores.userId] = userId
            it[ArcadeGameScores.game] = game
            it[bestStreak] = wins
        }

        wins > best -> ArcadeGameScores.update({ (ArcadeGameScores.userId eq userId) and (ArcadeGameScores.game eq game) }) {
            it[bestStreak] = wins
        }
    }
}

/** What the user has done in the arcade so far. */
data class ArcadeScore(val captures: Int, val streak: Int, val bestStreak: Int)

/**
 * The game being played: what its next capture pays (0 once it paid its most), the record of the
 * user in its minigame and whether this game has beaten the one there was.
 */
data class GameProgress(val nextReward: Long, val personalBest: Int, val newRecord: Boolean)

/** A capture: the score after it, what it paid, the balance after it and how the game goes. */
data class ArcadeResult(
    val score: ArcadeScore,
    val earned: Earnings,
    val balance: Money,
    val reputationGained: Int,
    val reputation: ReputationState,
    val game: GameProgress,
    val boost: ReputationBoost,
)

/** The start of a game, with the streak back at zero. */
data class ArcadeStart(val score: ArcadeScore, val game: GameProgress)

/** How the game that ended went; [position] is null while the user is not in its ranking. */
data class GameSummary(
    val score: ArcadeScore?,
    val balance: Money,
    val captures: Int,
    val earned: Long,
    val cap: Long,
    val position: Int?,
    val personalBest: Int,
    val newRecord: Boolean,
)

/** A place in the ranking: only what is public about the trainer, never ids or hashes. */
data class RankedTrainer(
    val rank: Int,
    val username: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    val bestStreak: Int,
)

class ArcadeRepository(
    private val database: Database,
    private val shiny: ShinyCatalog = ShinyCatalog.load(),
) {
    /** Starts a game of [game]: the streak and the pay start again, also if one was left halfway. */
    suspend fun startGame(userId: Long, game: ArcadeGame): ArcadeStart = query {
        ArcadeScores.insertIgnore { it[ArcadeScores.userId] = userId }
        ArcadeScores.update({ ArcadeScores.userId eq userId }) {
            it[streak] = 0
            it[gameCaptures] = 0
            it[ArcadeScores.game] = game.id
            it[gameNewRecord] = false
        }
        ArcadeStart(checkNotNull(scoreOf(userId)), GameProgress(nextReward(0), bestOf(userId, game.id), false))
    }

    /**
     * Counts one more capture, and one more in the streak, and pays it at once. An admin with
     * "always shiny" on is paid the same, but the capture counts for neither the captures nor the
     * streak, so the rankings stay as they were.
     */
    suspend fun registerCapture(userId: Long, rarity: Rarity = Rarity.COMMON, ball: String? = null): ArcadeResult = query {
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
        val row = gameOf(userId)
        val nth = row[ArcadeScores.gameCaptures]
        val game = row[ArcadeScores.game]
        var newRecord = row[ArcadeScores.gameNewRecord]
        val base = Rewards.arcadeCapture(nth)
        // The effect adds to the pay of this capture only: the cap and the next reward ignore it
        val earned = base.withEffectBonus(effectBonusOf(userId, ball, base.total.pokedollars))
        val score = checkNotNull(scoreOf(userId))
        var best = game?.let { bestOf(userId, it) } ?: 0
        // Without a game started there is no minigame to hold the record of
        if (counts && game != null && score.streak > best) {
            saveBest(userId, game, score.streak)
            ArcadeScores.update({ ArcadeScores.userId eq userId }) { it[gameNewRecord] = true }
            best = score.streak
            newRecord = true
        }
        // The points count with the arcade streak after this capture
        val boost = captureBoost(score.streak, raised = counts)
        val gained = arcadePoints(rarity, boost, shiny.fameOf(userId))
        val reputation = awardReputation(userId, gained)
        val progress = GameProgress(nextReward(nth), best, newRecord)
        ArcadeResult(score, earned, addToWallet(userId, earned.total), gained, reputation, progress, boost)
    }

    /**
     * A Pokémon got away: the streak starts again and the game ends, so the next one pays from
     * its first capture. Nothing to count for who never captured one.
     */
    suspend fun registerEscape(userId: Long): GameSummary = query { endGame(userId) }

    /** The player left the game, so the next one pays from its first capture and the streak is lost. */
    suspend fun finishGame(userId: Long): GameSummary = query { endGame(userId) }

    /** Sums up the game being played and then clears it. */
    private fun endGame(userId: Long): GameSummary {
        val row = ArcadeScores
            .select(ArcadeScores.game, ArcadeScores.gameCaptures, ArcadeScores.gameNewRecord)
            .where { ArcadeScores.userId eq userId }
            .forUpdate()
            .singleOrNull()
        val captures = row?.get(ArcadeScores.gameCaptures) ?: 0
        val game = row?.get(ArcadeScores.game)
        ArcadeScores.update({ ArcadeScores.userId eq userId }) {
            it[streak] = 0
            it[gameCaptures] = 0
            it[ArcadeScores.game] = null
            it[gameNewRecord] = false
        }
        return GameSummary(
            score = scoreOf(userId),
            balance = addToWallet(userId, Money()),
            captures = captures,
            earned = (1..captures).sumOf { Rewards.arcadeCapture(it).total.pokedollars },
            cap = RewardConfig.ARCADE_MAX,
            position = game?.let { placeOf(userId, it) },
            personalBest = game?.let { bestOf(userId, it) } ?: 0,
            newRecord = row?.get(ArcadeScores.gameNewRecord) ?: false,
        )
    }

    /**
     * The first [limit] places of the ranking of [game], best streak first. With [among] only
     * those users compete, which is where a ranking among friends would plug in.
     */
    suspend fun top(game: ArcadeGame, limit: Int, among: Collection<Long>? = null): List<RankedTrainer> = query {
        ranked()
            .where { within(game.id, among) }
            .orderBy(
                ArcadeGameScores.bestStreak to SortOrder.DESC,
                ArcadeGameScores.userId to SortOrder.ASC,
            )
            .limit(limit)
            .mapIndexed { index, row -> row.toTrainer(index + 1) }
    }

    /** Where the user stands in [game], or null while they have no record in it (or are not in [among]). */
    suspend fun standing(userId: Long, game: ArcadeGame, among: Collection<Long>? = null): RankedTrainer? = query {
        val position = placeOf(userId, game.id, among) ?: return@query null
        ranked()
            .where { (ArcadeGameScores.game eq game.id) and (ArcadeGameScores.userId eq userId) }
            .single()
            .toTrainer(position)
    }

    private fun placeOf(userId: Long, game: String, among: Collection<Long>? = null): Int? {
        val mine = bestOf(userId, game)
        if (mine == 0 || (among != null && userId !in among)) {
            return null
        }
        val ahead = ArcadeGameScores.select(ArcadeGameScores.userId)
            .where {
                within(game, among) and (
                    (ArcadeGameScores.bestStreak greater mine) or
                        ((ArcadeGameScores.bestStreak eq mine) and (ArcadeGameScores.userId less userId))
                    )
            }
            .count()
        return ahead.toInt() + 1
    }

    private fun within(game: String, among: Collection<Long>?): Op<Boolean> =
        (ArcadeGameScores.game eq game) and (among?.let { ArcadeGameScores.userId inList it } ?: Op.TRUE)

    private fun ranked() = ArcadeGameScores
        .join(Users, JoinType.INNER, ArcadeGameScores.userId, Users.id)
        .select(
            Users.username,
            Users.trainerSprite,
            Users.cardStyle,
            ArcadeGameScores.bestStreak,
        )

    private fun ResultRow.toTrainer(rank: Int) = RankedTrainer(
        rank = rank,
        username = this[Users.username],
        trainerSprite = this[Users.trainerSprite],
        cardStyle = this[Users.cardStyle],
        bestStreak = this[ArcadeGameScores.bestStreak],
    )

    private fun gameOf(userId: Long): ResultRow = ArcadeScores
        .select(ArcadeScores.game, ArcadeScores.gameCaptures, ArcadeScores.gameNewRecord)
        .where { ArcadeScores.userId eq userId }
        .single()

    /** The best streak of the user in [game], 0 while they have none. */
    private fun bestOf(userId: Long, game: String): Int = ArcadeGameScores
        .select(ArcadeGameScores.bestStreak)
        .where { (ArcadeGameScores.userId eq userId) and (ArcadeGameScores.game eq game) }
        .singleOrNull()
        ?.get(ArcadeGameScores.bestStreak) ?: 0

    private fun saveBest(userId: Long, game: String, streak: Int) {
        ArcadeGameScores.insertIgnore {
            it[ArcadeGameScores.userId] = userId
            it[ArcadeGameScores.game] = game
            it[bestStreak] = streak
        }
        ArcadeGameScores.update({ (ArcadeGameScores.userId eq userId) and (ArcadeGameScores.game eq game) }) {
            it[bestStreak] = streak
        }
    }

    /** What the capture after the [captures] of a game pays. */
    private fun nextReward(captures: Int): Long = Rewards.arcadeCapture(captures + 1).total.pokedollars

    private fun scoreOf(userId: Long): ArcadeScore? = ArcadeScores
        .select(ArcadeScores.captures, ArcadeScores.streak, ArcadeScores.bestStreak)
        .where { ArcadeScores.userId eq userId }
        .singleOrNull()
        ?.let { ArcadeScore(it[ArcadeScores.captures], it[ArcadeScores.streak], it[ArcadeScores.bestStreak]) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
