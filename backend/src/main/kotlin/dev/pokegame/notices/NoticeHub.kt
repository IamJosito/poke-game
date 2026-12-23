package dev.pokegame.notices

import dev.pokegame.sessions.SessionEndListener
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds

/**
 * How long a user is still online after closing their last stream. Vercel cuts the streams now and
 * then, and the browser opens another one: nobody has to notice.
 */
val OFFLINE_AFTER: Duration = 15.seconds

/**
 * An open notice stream: [signals] receives a value when there is something to tell it, and is
 * closed when its session ends. [sessionKey] is the hash of the session token, never the token.
 */
class NoticeConnection internal constructor(val userId: Long, val sessionKey: String) {
    // Conflated: several signals before the stream writes are one "go and look" all the same
    internal val signals = Channel<Unit>(Channel.CONFLATED)

    private val notice = AtomicBoolean()
    private val prices = AtomicBoolean()
    private val friends = AtomicBoolean()
    private val live = AtomicBoolean()

    internal fun tellNotice() {
        notice.set(true)
        signals.trySend(Unit)
    }

    internal fun tellPrices() {
        prices.set(true)
        signals.trySend(Unit)
    }

    internal fun tellFriends() {
        friends.set(true)
        signals.trySend(Unit)
    }

    internal fun tellLive() {
        live.set(true)
        signals.trySend(Unit)
    }

    /** Whether there was a new notice since the last time this was asked. */
    internal fun takeNotice() = notice.getAndSet(false)

    /** Whether the prices changed since the last time this was asked. */
    internal fun takePrices() = prices.getAndSet(false)

    /** Whether something about the friends changed since the last time this was asked. */
    internal fun takeFriends() = friends.getAndSet(false)

    /** Whether something about the live trades changed since the last time this was asked. */
    internal fun takeLive() = live.getAndSet(false)
}

/**
 * The open streams of a user who is online. It outlives the last one for a while: [departures]
 * tells whether another one was closed since a wait began. Changed only inside the map of the hub.
 */
private class UserStreams {
    val open: MutableSet<NoticeConnection> = ConcurrentHashMap.newKeySet()
    var departures = 0
}

/**
 * The open notice streams, in memory (the API runs as a single instance), keyed by user, each
 * user with as many as devices or tabs. It never touches the database.
 *
 * It also knows who is online: who has a stream open, or closed the last one less than
 * [offlineAfter] ago. The waits run in [scope].
 */
class NoticeHub(
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
    private val offlineAfter: Duration = OFFLINE_AFTER,
) : SessionEndListener {
    private val connections = ConcurrentHashMap<Long, UserStreams>()

    /** Called with a user when they come online or go offline. */
    @Volatile
    var presenceChanged: (Long) -> Unit = {}

    fun register(userId: Long, sessionKey: String): NoticeConnection {
        val connection = NoticeConnection(userId, sessionKey)
        var cameOnline = false
        // Added inside compute, so it never races with going offline
        connections.compute(userId) { _, streams ->
            cameOnline = streams == null
            (streams ?: UserStreams()).apply { open.add(connection) }
        }
        if (cameOnline) presenceChanged(userId)
        return connection
    }

    fun unregister(connection: NoticeConnection) {
        connection.signals.close()
        val userId = connection.userId
        var departure: Int? = null
        connections.computeIfPresent(userId) { _, streams ->
            if (streams.open.remove(connection) && streams.open.isEmpty()) departure = ++streams.departures
            streams
        }
        departure?.let {
            scope.launch {
                delay(offlineAfter)
                leave(userId, it)
            }
        }
    }

    /** Goes offline, unless another stream was opened since that [departure]. */
    private fun leave(userId: Long, departure: Int) {
        var left = false
        connections.computeIfPresent(userId) { _, streams ->
            left = streams.open.isEmpty() && streams.departures == departure
            if (left) null else streams
        }
        if (left) presenceChanged(userId)
    }

    fun isOnline(userId: Long): Boolean = connections.containsKey(userId)

    /** Tells every open stream of [userIds] that their friends or requests changed. Call it after the commit. */
    fun friendsChanged(vararg userIds: Long) {
        userIds.forEach { userId -> connections[userId]?.open?.forEach { it.tellFriends() } }
    }

    /** Tells every open stream of [userId] that an invitation or a room of a live trade changed. */
    fun liveChanged(userId: Long) {
        connections[userId]?.open?.forEach { it.tellLive() }
    }

    /** Tells every open stream of [userId] that there is something new. Call it after the commit. */
    fun notify(userId: Long) {
        connections[userId]?.open?.forEach { it.tellNotice() }
    }

    /** Tells every open stream, of any user, that the prices changed. Call it after the commit. */
    fun pricesChanged() {
        connections.values.forEach { streams -> streams.open.forEach { it.tellPrices() } }
    }

    /** Ends the streams opened with the session of [sessionKey], once it is logged out. */
    override fun sessionEnded(sessionKey: String) {
        connections.values.forEach { streams ->
            streams.open.filter { it.sessionKey == sessionKey }.forEach { it.signals.close() }
        }
    }

    /** Ends the streams of [userId], all but those of [keptSessionKey] if given. */
    override fun userSessionsEnded(userId: Long, keptSessionKey: String?) {
        connections[userId]?.open?.filter { it.sessionKey != keptSessionKey }?.forEach { it.signals.close() }
    }

    /** How many streams [userId] has open. */
    fun openStreams(userId: Long): Int = connections[userId]?.open?.size ?: 0
}
