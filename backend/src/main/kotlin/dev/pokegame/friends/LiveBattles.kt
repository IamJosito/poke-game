package dev.pokegame.friends

import dev.pokegame.battle.toBattle
import dev.pokegame.notices.NoticeHub
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.Clock
import java.time.Instant
import java.util.UUID
import kotlin.random.Random
import kotlin.time.Duration
import kotlin.time.TimeMark
import kotlin.time.TimeSource

sealed interface ChallengeResult {
    data class Challenged(val id: String) : ChallengeResult
    data object NotFriends : ChallengeResult
    data object Offline : ChallengeResult

    /** [self]: who challenges is the one with something else going on. */
    data class Busy(val self: Boolean) : ChallengeResult
    data object NoTeam : ChallengeResult
}

sealed interface AcceptChallengeResult {
    data class Accepted(val room: String) : AcceptChallengeResult
    data object NotFound : AcceptChallengeResult

    /** [self]: who accepts is the one in a trade or a battle, or without a team. */
    data class Busy(val self: Boolean) : AcceptChallengeResult
    data class NoTeam(val self: Boolean) : AcceptChallengeResult
}

/** A challenge as who received it sees it. [notice] is how long its notice still is on screen. */
data class ReceivedChallenge(
    val id: String,
    val from: Friend,
    val mode: FriendBattleMode,
    val createdAt: Instant,
    val notice: Duration,
)

/** What [friend] answered to a challenge. */
data class ChallengeAnswer(val id: String, val friend: Friend, val accepted: Boolean)

/** What the battles have for a user. [room] is the one they have to be in. */
data class BattleSituation(val room: String?, val answers: List<ChallengeAnswer>)

/**
 * The battles between friends: who challenged whom and the open rooms. Like the trades, they are in
 * memory and a restart calls them all off. [trades] is the lock of everything here, so that being
 * in a trade and in a battle exclude each other. [battles] keeps what they leave.
 */
class LiveBattles(
    private val friends: FriendRepository,
    private val teams: FriendTeamRepository,
    private val battles: FriendBattleRepository,
    private val trades: LiveTrades,
    private val hub: NoticeHub,
    private val scope: CoroutineScope,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
) {
    private class Challenge(
        val id: String,
        val from: Friend,
        val to: Friend,
        val mode: FriendBattleMode,
        /** The one of who challenges, in an even battle */
        val teamId: Long?,
        val createdAt: Instant,
        /** Since when they can see it: null while they fight another friend */
        var shownAt: TimeMark?,
    ) {
        fun involves(userId: Long) = from.id == userId || to.id == userId
    }

    private val times = trades.times

    // All guarded by the trades
    private val challenges = mutableMapOf<String, Challenge>()
    private val rooms = mutableMapOf<String, LiveRoom>()
    private val answers = mutableMapOf<Long, List<ChallengeAnswer>>()

    /** Whether [userId] is in a battle that goes on. */
    fun isFighting(userId: Long): Boolean =
        synchronized(trades) { rooms.values.any { !it.isOver && userId in it.players } }

    /** Another challenge to the same friend takes the place of the one before. */
    suspend fun challenge(userId: Long, friendId: Long, mode: FriendBattleMode, teamId: Long?): ChallengeResult {
        val friend = friends.friend(userId, friendId) ?: return ChallengeResult.NotFriends
        val self = friends.friend(friendId, userId) ?: return ChallengeResult.NotFriends
        val hasTeam = teams.forBattle(userId, mode, teamId).isNotEmpty()
        val id = newId()
        synchronized(trades) {
            if (!hub.isOnline(friendId)) return ChallengeResult.Offline
            if (isBusy(userId)) return ChallengeResult.Busy(self = true)
            // One in a battle sees it when it ends
            if (trades.isTrading(friendId)) return ChallengeResult.Busy(self = false)
            if (!hasTeam) return ChallengeResult.NoTeam
            challenges.values.removeAll { it.from.id == userId && it.to.id == friendId }
            val shownAt = if (isFighting(friendId)) null else TimeSource.Monotonic.markNow()
            challenges[id] = Challenge(id, self, friend, mode, teamId, clock.instant(), shownAt)
        }
        hub.friendsChanged(friendId)
        return ChallengeResult.Challenged(id)
    }

    /** The ones [userId] has to answer, the oldest first. */
    fun received(userId: Long): List<ReceivedChallenge> = synchronized(trades) {
        challenges.values.filter { it.to.id == userId }.mapNotNull { challenge ->
            challenge.shownAt?.let {
                val notice = (times.challengeNotice - it.elapsedNow()).coerceAtLeast(Duration.ZERO)
                ReceivedChallenge(challenge.id, challenge.from, challenge.mode, challenge.createdAt, notice)
            }
        }
    }

    /** Opens the battle, with the teams as they are now. In an even one, [teamId] is the one of [userId]. */
    suspend fun accept(userId: Long, challengeId: String, teamId: Long?): AcceptChallengeResult {
        val challenge = synchronized(trades) { find(userId, challengeId) } ?: return AcceptChallengeResult.NotFound
        val id = newId()
        var opened = false
        try {
            val (own, theirs) = fighters(id, challenge, teamId)
            val room = synchronized(trades) {
                // It may have been called off or answered meanwhile
                find(userId, challengeId) ?: return AcceptChallengeResult.NotFound
                if (isBusy(userId)) return AcceptChallengeResult.Busy(self = true)
                if (isBusy(challenge.from.id)) return AcceptChallengeResult.Busy(self = false)
                if (own.team.isEmpty()) return AcceptChallengeResult.NoTeam(self = true)
                if (theirs.team.isEmpty()) return AcceptChallengeResult.NoTeam(self = false)
                // Also the one that who accepts may have sent
                challenges.values.removeAll { it.involves(userId) && it.involves(challenge.from.id) }
                opened = true
                open(id, challenge.mode, theirs, own).also {
                    rooms[id] = it
                    it.players.forEach(trades::friendBattleStarted)
                }
            }
            room.open()
            tellAnswer(challenge.from.id, ChallengeAnswer(challenge.id, challenge.to, accepted = true))
            room.players.forEach { hub.liveChanged(it) }
            hub.friendsChanged(*room.players.toLongArray())
            return AcceptChallengeResult.Accepted(id)
        } finally {
            // Whoever is not going to fight does not hold their copies either
            if (!opened && challenge.mode == FriendBattleMode.NORMAL) {
                withContext(NonCancellable) { battles.free(id) }
            }
        }
    }

    /** Who accepts, with [teamId] in an even battle, and who challenged. The copies of a normal one are held. */
    private suspend fun fighters(room: String, challenge: Challenge, teamId: Long?): Pair<Fighter, Fighter> {
        val (from, to) = challenge.from to challenge.to
        if (challenge.mode == FriendBattleMode.EVEN) {
            return Fighter(to.toResponse(hub), teams.forBattle(to.id, challenge.mode, teamId)) to
                Fighter(from.toResponse(hub), teams.forBattle(from.id, challenge.mode, challenge.teamId))
        }
        val held = battles.hold(room, to.id, from.id)
        fun fighter(friend: Friend): Fighter {
            val copies = held.getValue(friend.id)
            return Fighter(friend.toResponse(hub), copies.map { it.toBattle() }, copies.map { it.id })
        }
        return fighter(to) to fighter(from)
    }

    /** False when [userId] has no such challenge to answer. */
    fun reject(userId: Long, challengeId: String): Boolean {
        val challenge = synchronized(trades) {
            find(userId, challengeId)?.also { challenges.remove(it.id) }
        } ?: return false
        // Their other tabs have it on screen too
        hub.friendsChanged(userId)
        tellAnswer(challenge.from.id, ChallengeAnswer(challenge.id, challenge.to, accepted = false))
        return true
    }

    /** The room, if [userId] has something to do in it. */
    fun room(userId: Long, roomId: String): LiveRoom? =
        synchronized(trades) { rooms[roomId] }?.takeIf { it.awaits(userId) }

    fun situation(userId: Long): BattleSituation = synchronized(trades) {
        val own = rooms.values.filter { it.awaits(userId) }
        // One that has just ended may still be there while the next one has begun
        BattleSituation((own.firstOrNull { !it.isOver } ?: own.lastOrNull())?.id, answers[userId].orEmpty())
    }

    /** Who is offline neither answers nor waits for an answer. */
    fun wentOffline(userId: Long) = callOff { it.involves(userId) }

    /** Two friends are not so any more: nothing goes on between them. [by] ended it, and loses. */
    suspend fun friendshipEnded(by: Long, otherId: Long) {
        callOff { it.involves(by) && it.involves(otherId) }
        synchronized(trades) { rooms.values.filter { it.players == setOf(by, otherId) } }.forEach { it.close(by) }
    }

    /** Holding the lock only. */
    private fun isBusy(userId: Long) = isFighting(userId) || trades.isTrading(userId)

    /** Holding the lock only. */
    private fun find(userId: Long, challengeId: String): Challenge? =
        challenges[challengeId]?.takeIf { it.to.id == userId && it.shownAt != null }

    /** It just disappears: there is nothing to tell about it. */
    private fun callOff(which: (Challenge) -> Boolean) {
        val gone = synchronized(trades) { challenges.values.filter(which).onEach { challenges.remove(it.id) } }
        gone.forEach { hub.friendsChanged(it.to.id) }
    }

    private fun open(id: String, mode: FriendBattleMode, one: Fighter, two: Fighter) =
        BattleRoom(id, mode, one, two, battles, scope, times.back, times.turn, random) {
            ended(id, setOf(one.person.id, two.person.id))
        }

    /** Both are free again: what waited for the battle to end is shown now. */
    private fun ended(roomId: String, players: Set<Long>) {
        synchronized(trades) {
            challenges.values
                .filter { it.to.id in players && it.shownAt == null }
                .forEach { it.shownAt = TimeSource.Monotonic.markNow() }
            players.forEach(trades::friendBattleEnded)
        }
        hub.friendsChanged(*players.toLongArray())
        // It stays for as long as someone can come back to see how it ended
        scope.launch {
            delay(times.back)
            synchronized(trades) { rooms.remove(roomId) }
        }
    }

    private fun tellAnswer(userId: Long, answer: ChallengeAnswer) {
        synchronized(trades) { answers[userId] = answers[userId].orEmpty() + answer }
        hub.liveChanged(userId)
        scope.launch {
            delay(times.cancellation)
            synchronized(trades) {
                val left = answers[userId].orEmpty() - answer
                if (left.isEmpty()) answers.remove(userId) else answers[userId] = left
            }
        }
    }

    private fun newId() = UUID.randomUUID().toString()
}
