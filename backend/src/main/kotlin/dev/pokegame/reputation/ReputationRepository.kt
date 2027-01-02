package dev.pokegame.reputation

import dev.pokegame.database.DateColumnType
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import org.jetbrains.exposed.v1.jdbc.upsert

private object Reputations : Table("reputation") {
    val userId = long("user_id")
    val level = integer("level")
    val points = integer("points")
    val storyStreak = integer("story_streak")
    val battleStreak = integer("battle_streak")
}

private fun lock(userId: Long) = Reputations
    .select(Reputations.level, Reputations.points, Reputations.storyStreak)
    .where { Reputations.userId eq userId }
    .forUpdate()
    .single()

private fun ensure(userId: Long) {
    Reputations.insertIgnore { it[Reputations.userId] = userId }
}

/** The reputation of a user, level 1 with nothing for who has none yet. Runs inside the caller's transaction. */
fun reputationOf(userId: Long): ReputationState {
    val row = Reputations
        .select(Reputations.level, Reputations.points)
        .where { Reputations.userId eq userId }
        .singleOrNull() ?: return ReputationState(1, 0)
    return ReputationState(row[Reputations.level], row[Reputations.points])
}

/** The level of each of [userIds] that has any reputation; the rest are at level 1. Runs inside the caller's transaction. */
fun levelsOf(userIds: List<Long>): Map<Long, Int> = Reputations
    .select(Reputations.userId, Reputations.level)
    .where { Reputations.userId inList userIds }
    .associate { it[Reputations.userId] to it[Reputations.level] }

/** Adds [gained] points to the user and returns where they stand. Runs inside the caller's transaction. */
fun awardReputation(userId: Long, gained: Int): ReputationState {
    ensure(userId)
    val row = lock(userId)
    val after = addPoints(ReputationState(row[Reputations.level], row[Reputations.points]), gained)
    store(userId, after)
    return after
}

/** One more capture in the story streak; returns the streak after it. */
fun raiseStoryStreak(userId: Long): Int {
    ensure(userId)
    val streak = lock(userId)[Reputations.storyStreak] + 1
    Reputations.update({ Reputations.userId eq userId }) { it[storyStreak] = streak }
    return streak
}

/** The story streak is lost. */
fun resetStoryStreak(userId: Long) {
    Reputations.update({ Reputations.userId eq userId }) { it[storyStreak] = 0 }
}

/** Story battles won in a row. Runs inside the caller's transaction. */
fun battleStreakOf(userId: Long): Int = Reputations
    .select(Reputations.battleStreak)
    .where { Reputations.userId eq userId }
    .singleOrNull()
    ?.get(Reputations.battleStreak) ?: 0

/** One more story battle won in a row; returns the streak after it. */
fun raiseBattleStreak(userId: Long): Int {
    ensure(userId)
    // Locked so two wins cannot count as one
    lock(userId)
    val streak = battleStreakOf(userId) + 1
    Reputations.update({ Reputations.userId eq userId }) { it[battleStreak] = streak }
    return streak
}

private object StreakShields : Table("streak_shields") {
    val userId = long("user_id")
    val usedOn = registerColumn("used_on", DateColumnType())
    val losses = integer("losses")

    override val primaryKey = PrimaryKey(userId)
}

/**
 * A battle against a trainer is lost. The first [forgiven] losses of each [today] that would end a streak leave it as
 * it is, and then true is answered; any other ends it. Inside a transaction only.
 */
fun loseBattleStreak(userId: Long, today: LocalDate, forgiven: Int): Boolean {
    if (forgiven > 0 && battleStreakOf(userId) > 0) {
        // Locked so two losses at once cannot take the same pardon
        lock(userId)
        val used = StreakShields.select(StreakShields.losses)
            .where { (StreakShields.userId eq userId) and (StreakShields.usedOn eq today) }
            .singleOrNull()
            ?.get(StreakShields.losses) ?: 0
        if (used < forgiven) {
            StreakShields.upsert {
                it[StreakShields.userId] = userId
                it[usedOn] = today
                it[losses] = used + 1
            }
            return true
        }
    }
    resetBattleStreak(userId)
    return false
}

/** Forgets the pardons used, for the reset of an account. Inside a transaction only. */
fun forgetStreakShields(userId: Long) {
    StreakShields.deleteWhere { StreakShields.userId eq userId }
}

/** The battle streak is lost. */
fun resetBattleStreak(userId: Long) {
    Reputations.update({ Reputations.userId eq userId }) { it[battleStreak] = 0 }
}

private fun store(userId: Long, state: ReputationState) {
    Reputations.update({ Reputations.userId eq userId }) {
        it[level] = state.level
        it[points] = state.points
    }
}

class ReputationRepository(private val database: Database) {
    suspend fun reputation(userId: Long): ReputationState = query { reputationOf(userId) }

    suspend fun resetStreak(userId: Long) = query { resetStoryStreak(userId) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
