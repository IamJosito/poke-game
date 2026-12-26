package dev.pokegame.friends

import dev.pokegame.notices.NoticeHub
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/** How long each thing of the live trades and battles waits. */
data class LiveTimes(
    /** To answer an invitation */
    val invitation: Duration = 60.seconds,
    /** To come back to a room after losing the connection, or to arrive the first time */
    val back: Duration = 10.seconds,
    /** To say who one is after connecting */
    val authentication: Duration = 5.seconds,
    /** Between two signs of life of the server */
    val ping: Duration = 5.seconds,
    /** That someone can be told that a trade was called off */
    val cancellation: Duration = 30.seconds,
    /** That the notice of a challenge is on screen, before it is only among the requests */
    val challengeNotice: Duration = 10.seconds,
    /** To choose in each turn of a battle */
    val turn: Duration = 60.seconds,
)

sealed interface InviteResult {
    data class Invited(val id: String, val expiresIn: Duration) : InviteResult
    data object NotFriends : InviteResult
    data object Offline : InviteResult

    /** [self]: who invites is the one with another trade going on. */
    data class Busy(val self: Boolean) : InviteResult
}

/** An invitation as who received it sees it. */
data class ReceivedInvitation(val id: String, val from: Friend, val remaining: Duration, val total: Duration)

/** A trade that [friend] called off, did not accept or did not answer. */
data class CancelledTrade(val id: String, val friend: Friend)

/** What the live trades have for a user. [room] is the one they have to be in. */
data class LiveSituation(val invitation: ReceivedInvitation?, val room: String?, val cancelled: List<CancelledTrade>)

/**
 * The live trades: who invited whom and the open rooms, in memory (the API runs as a single
 * instance), so a restart calls them all off without changes. [hub] tells the browsers to ask for
 * their [situation]; the waits run in [scope].
 *
 * [inFriendBattle] says who is in a battle against a friend: the invitations they sent or received
 * wait for it to end, and their time starts when [friendBattleEnded] is called. This object is also
 * the lock of the battles, so nobody can be in a trade and in a battle at once.
 */
class LiveTrades(
    private val friends: FriendRepository,
    private val offers: OfferRepository,
    private val hub: NoticeHub,
    private val scope: CoroutineScope,
    val times: LiveTimes = LiveTimes(),
    private val inFriendBattle: (Long) -> Boolean = { false },
) {
    private class Invitation(val id: String, val from: Friend, val to: Friend) {
        /** Null while it waits for a battle of one of the two to end */
        var startedAt: TimeMark? = null
        var expiry: Job? = null

        fun involves(userId: Long) = from.id == userId || to.id == userId
    }

    // All guarded by this object
    private val invitations = mutableMapOf<String, Invitation>()
    private val rooms = mutableMapOf<String, LiveRoom>()
    private val cancellations = mutableMapOf<Long, List<CancelledTrade>>()

    suspend fun invite(userId: Long, friendId: Long): InviteResult {
        val friend = friends.friend(userId, friendId) ?: return InviteResult.NotFriends
        val self = friends.friend(friendId, userId) ?: return InviteResult.NotFriends
        val invitation = Invitation(newId(), self, friend)
        synchronized(this) {
            if (!hub.isOnline(friendId)) return InviteResult.Offline
            if (isBusy(userId) || inFriendBattle(userId)) return InviteResult.Busy(self = true)
            if (isBusy(friendId)) return InviteResult.Busy(self = false)
            invitations[invitation.id] = invitation
            if (!inFriendBattle(friendId)) start(invitation)
        }
        return InviteResult.Invited(invitation.id, times.invitation)
    }

    /** Opens the room and answers its id, or null when [userId] has no such invitation to answer. */
    suspend fun accept(userId: Long, invitationId: String): String? {
        val room = synchronized(this) {
            val invitation = takeReceived(userId, invitationId) ?: return null
            open(invitation).also { rooms[it.id] = it }
        }
        room.open()
        room.players.forEach { hub.liveChanged(it) }
        return room.id
    }

    /** False when [userId] has no such invitation to answer. */
    fun reject(userId: Long, invitationId: String): Boolean {
        val invitation = synchronized(this) { takeReceived(userId, invitationId) } ?: return false
        // Their other tabs have it on screen too
        hub.liveChanged(userId)
        tellCancelled(invitation.from.id, invitation.id, invitation.to)
        return true
    }

    /** The room, if [userId] has something to do in it. */
    fun room(userId: Long, roomId: String): LiveRoom? =
        synchronized(this) { rooms[roomId] }?.takeIf { it.awaits(userId) }

    fun situation(userId: Long): LiveSituation = synchronized(this) {
        val invitation = invitations.values.firstOrNull { it.to.id == userId && it.startedAt != null }
        LiveSituation(
            invitation?.let {
                val elapsed = checkNotNull(it.startedAt).elapsedNow()
                val remaining = (times.invitation - elapsed).coerceAtLeast(Duration.ZERO)
                ReceivedInvitation(it.id, it.from, remaining, times.invitation)
            },
            rooms.values.firstOrNull { it.awaits(userId) }?.id,
            cancellations[userId].orEmpty(),
        )
    }

    /** Who is offline neither answers nor waits for an answer. */
    fun wentOffline(userId: Long) = callOff { it.involves(userId) }

    /** Two friends are not so any more: nothing goes on between them. [by] ended it. */
    suspend fun friendshipEnded(by: Long, otherId: Long) {
        callOff { it.involves(by) && it.involves(otherId) }
        synchronized(this) { rooms.values.filter { it.players == setOf(by, otherId) } }.forEach { it.close(by) }
    }

    /** The invitations of [userId] wait from now on, out of sight. */
    fun friendBattleStarted(userId: Long) = synchronized(this) {
        invitations.values.filter { it.involves(userId) && it.startedAt != null }.forEach {
            it.expiry?.cancel()
            it.startedAt = null
            hub.liveChanged(it.to.id)
        }
    }

    /** The invitations that waited for the battle of [userId] against a friend get their time now. */
    fun friendBattleEnded(userId: Long) = synchronized(this) {
        invitations.values
            .filter { it.involves(userId) && it.startedAt == null }
            .filterNot { inFriendBattle(it.from.id) || inFriendBattle(it.to.id) }
            .forEach { start(it) }
    }

    /** Whether [userId] is in a trade that goes on. */
    fun isTrading(userId: Long): Boolean =
        synchronized(this) { rooms.values.any { !it.isOver && userId in it.players } }

    /** Holding this object only. */
    private fun isBusy(userId: Long): Boolean =
        invitations.values.any { it.involves(userId) } || isTrading(userId)

    /** Holding this object only. */
    private fun start(invitation: Invitation) {
        invitation.startedAt = TimeSource.Monotonic.markNow()
        invitation.expiry = scope.launch {
            delay(times.invitation)
            expire(invitation)
        }
        hub.liveChanged(invitation.to.id)
    }

    private fun expire(invitation: Invitation) {
        synchronized(this) { invitations.remove(invitation.id) } ?: return
        hub.liveChanged(invitation.to.id)
        tellCancelled(invitation.from.id, invitation.id, invitation.to)
    }

    /** Holding this object only. */
    private fun takeReceived(userId: Long, invitationId: String): Invitation? {
        val invitation = invitations[invitationId]?.takeIf { it.to.id == userId && it.startedAt != null }
        invitation?.expiry?.cancel()
        return invitation?.also { invitations.remove(it.id) }
    }

    /** Both of them see it: one stops seeing the invitation, or waiting for the answer. */
    private fun callOff(which: (Invitation) -> Boolean) {
        val gone = synchronized(this) {
            invitations.values.filter(which).onEach {
                it.expiry?.cancel()
                invitations.remove(it.id)
            }
        }
        gone.forEach {
            tellCancelled(it.from.id, it.id, it.to)
            // Whoever has not seen the invitation yet has nothing to know
            if (it.startedAt != null) tellCancelled(it.to.id, it.id, it.from)
        }
    }

    private fun open(invitation: Invitation): LiveRoom {
        val id = newId()
        val (from, to) = invitation.from to invitation.to
        return TradeRoom(
            id,
            mapOf(from.id to from.toResponse(hub), to.id to to.toResponse(hub)),
            offers,
            scope,
            times.back,
            cancelled = { userId -> tellCancelled(userId, id, if (userId == from.id) to else from) },
            finished = { forgetLater(id) },
        )
    }

    /** It stays for as long as someone can come back to see how it ended. */
    private fun forgetLater(roomId: String) {
        scope.launch {
            delay(times.back)
            synchronized(this@LiveTrades) { rooms.remove(roomId) }
        }
    }

    private fun tellCancelled(userId: Long, id: String, friend: Friend) {
        val cancelled = CancelledTrade(id, friend)
        synchronized(this) { cancellations[userId] = cancellations[userId].orEmpty() + cancelled }
        hub.liveChanged(userId)
        scope.launch {
            delay(times.cancellation)
            synchronized(this@LiveTrades) {
                val left = cancellations[userId].orEmpty() - cancelled
                if (left.isEmpty()) cancellations.remove(userId) else cancellations[userId] = left
            }
        }
    }

    private fun newId() = UUID.randomUUID().toString()
}
