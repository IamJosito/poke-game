package dev.pokegame.notices

import dev.pokegame.sessions.SessionEndListener
import kotlinx.coroutines.channels.Channel
import java.util.concurrent.ConcurrentHashMap

/**
 * An open notice stream: [signals] receives a value when its user gets a new notice, and is
 * closed when its session ends. [sessionKey] is the hash of the session token, never the token.
 */
class NoticeConnection internal constructor(val userId: Long, val sessionKey: String) {
    // Conflated: several notices before the stream writes are one "go and look" all the same
    internal val signals = Channel<Unit>(Channel.CONFLATED)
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
        connections[userId]?.forEach { it.signals.trySend(Unit) }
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
