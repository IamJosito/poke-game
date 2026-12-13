package dev.pokegame.notices

import dev.pokegame.sessions.SessionEndListener
import kotlinx.coroutines.channels.Channel
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * An open notice stream: [signals] receives a value when there is something to tell it, and is
 * closed when its session ends. [sessionKey] is the hash of the session token, never the token.
 */
class NoticeConnection internal constructor(val userId: Long, val sessionKey: String) {
    // Conflated: several signals before the stream writes are one "go and look" all the same
    internal val signals = Channel<Unit>(Channel.CONFLATED)

    private val notice = AtomicBoolean()
    private val prices = AtomicBoolean()

    internal fun tellNotice() {
        notice.set(true)
        signals.trySend(Unit)
    }

    internal fun tellPrices() {
        prices.set(true)
        signals.trySend(Unit)
    }

    /** Whether there was a new notice since the last time this was asked. */
    internal fun takeNotice() = notice.getAndSet(false)

    /** Whether the prices changed since the last time this was asked. */
    internal fun takePrices() = prices.getAndSet(false)
}

/**
 * The open notice streams, in memory (the API runs as a single instance), keyed by user, each
 * user with as many as devices or tabs. It never touches the database.
 */
class NoticeHub : SessionEndListener {
    private val connections = ConcurrentHashMap<Long, MutableSet<NoticeConnection>>()

    fun register(userId: Long, sessionKey: String): NoticeConnection {
        val connection = NoticeConnection(userId, sessionKey)
        // Added inside compute, so it never races with unregister dropping an empty set
        connections.compute(userId) { _, set -> (set ?: ConcurrentHashMap.newKeySet()).apply { add(connection) } }
        return connection
    }

    fun unregister(connection: NoticeConnection) {
        connection.signals.close()
        connections.computeIfPresent(connection.userId) { _, set ->
            set.remove(connection)
            set.ifEmpty { null }
        }
    }

    /** Tells every open stream of [userId] that there is something new. Call it after the commit. */
    fun notify(userId: Long) {
        connections[userId]?.forEach { it.tellNotice() }
    }

    /** Tells every open stream, of any user, that the prices changed. Call it after the commit. */
    fun pricesChanged() {
        connections.values.forEach { set -> set.forEach { it.tellPrices() } }
    }

    /** Ends the streams opened with the session of [sessionKey], once it is logged out. */
    override fun sessionEnded(sessionKey: String) {
        connections.values.forEach { set -> set.filter { it.sessionKey == sessionKey }.forEach { it.signals.close() } }
    }

    /** Ends the streams of [userId], all but those of [keptSessionKey] if given. */
    override fun userSessionsEnded(userId: Long, keptSessionKey: String?) {
        connections[userId]?.filter { it.sessionKey != keptSessionKey }?.forEach { it.signals.close() }
    }

    /** How many streams [userId] has open. */
    fun openStreams(userId: Long): Int = connections[userId]?.size ?: 0
}
