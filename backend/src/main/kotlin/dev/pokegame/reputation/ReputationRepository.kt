package dev.pokegame.reputation

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object Reputations : Table("reputation") {
    val userId = long("user_id")
    val level = integer("level")
    val points = integer("points")
    val saved = integer("saved")
    val storyStreak = integer("story_streak")
    val battleStreak = integer("battle_streak")
}

private fun lock(userId: Long) = Reputations
    .select(Reputations.level, Reputations.points, Reputations.saved, Reputations.storyStreak)
    .where { Reputations.userId eq userId }
    .forUpdate()
    .single()

private fun ensure(userId: Long) {
    Reputations.insertIgnore { it[Reputations.userId] = userId }
}

/** The reputation of a user, level 1 with nothing for who has none yet. Runs inside the caller's transaction. */
fun reputationOf(userId: Long): ReputationState {
    val row = Reputations
        .select(Reputations.level, Reputations.points, Reputations.saved)
        .where { Reputations.userId eq userId }
        .singleOrNull() ?: return stateOf(1, 0, 0, MEDALS)
    return stateOf(row[Reputations.level], row[Reputations.points], row[Reputations.saved], MEDALS)
}

/** Adds [gained] points to the user and returns where they stand. Runs inside the caller's transaction. */
fun awardReputation(userId: Long, gained: Int): ReputationState {
    ensure(userId)
    val row = lock(userId)
    val after = addPoints(stateOf(row[Reputations.level], row[Reputations.points], row[Reputations.saved], MEDALS), gained, MEDALS)
    store(userId, after)
    return after
}

/** Spends the saved points; to call when the user wins a medal. Nothing calls it yet. */
fun applySavedReputation(userId: Long): ReputationState {
    ensure(userId)
    val row = lock(userId)
    val after = applySaved(stateOf(row[Reputations.level], row[Reputations.points], row[Reputations.saved], MEDALS), MEDALS)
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

/** One more story battle won in a row. */
fun raiseBattleStreak(userId: Long) {
    ensure(userId)
    // Locked so two wins cannot count as one
    lock(userId)
    val streak = battleStreakOf(userId) + 1
    Reputations.update({ Reputations.userId eq userId }) { it[battleStreak] = streak }
}

/** The battle streak is lost. */
fun resetBattleStreak(userId: Long) {
    Reputations.update({ Reputations.userId eq userId }) { it[battleStreak] = 0 }
}

private fun store(userId: Long, state: ReputationState) {
    Reputations.update({ Reputations.userId eq userId }) {
        it[level] = state.level
        it[points] = state.points
        it[saved] = state.saved
    }
}

class ReputationRepository(private val database: Database) {
    suspend fun reputation(userId: Long): ReputationState = query { reputationOf(userId) }

    suspend fun resetStreak(userId: Long) = query { resetStoryStreak(userId) }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
