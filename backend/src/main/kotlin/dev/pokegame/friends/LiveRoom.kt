package dev.pokegame.friends

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlin.time.Duration

/** Messages that may wait for a browser that does not read them, before giving it up for lost. */
private const val MAX_WAITING_EVENTS = 64

/** One browser in a room. What it is told waits in [outbox], so a slow one never holds the other. */
class LiveConnection(val userId: Long, val client: String) {
    internal val outbox = Channel<LiveEvent>(MAX_WAITING_EVENTS)

    fun tell(event: LiveEvent) {
        if (outbox.trySend(event).isFailure) close()
    }

    /** What was already said is still sent. */
    fun close() {
        outbox.close()
    }
}

/**
 * A place in memory where two friends do something at the same time. It knows who is connected and
 * gives [back] to return to whoever is not, also to arrive the first time; what they do inside is
 * up to each kind of room. Everything that happens in it goes one at a time.
 */
abstract class LiveRoom(
    val id: String,
    val players: Set<Long>,
    private val scope: CoroutineScope,
    private val back: Duration,
) {
    private val turn = Mutex()
    private val connections = mutableMapOf<Long, LiveConnection>()
    private val absences = mutableMapOf<Long, Job>()

    /** How it ended for those who have not been told yet */
    private val endings = mutableMapOf<Long, LiveEvent>()

    /** Nothing else can happen. It may still be there for someone to find out how it ended. */
    @Volatile
    var isOver = false
        private set

    /** Whether [userId] has a reason to come in: it goes on, or they do not know how it ended. */
    @Volatile
    private var awaited: Set<Long> = players

    fun awaits(userId: Long): Boolean = userId in awaited

    /** Everyone has to arrive in time. */
    suspend fun open() = turn.withLock { players.forEach { waitFor(it) } }

    /**
     * False when the user is already in it from another tab or device. The same one takes its place
     * back, as the server may take longer than the browser to notice that a connection was cut.
     */
    suspend fun join(connection: LiveConnection): Boolean = turn.withLock {
        val userId = connection.userId
        val current = connections[userId]
        if (current != null && current.client != connection.client) return false
        current?.close()
        connections[userId] = connection
        absences.remove(userId)?.cancel()
        val ending = endings[userId]
        if (ending != null) connection.tell(ending) else joined(userId)
        true
    }

    /** [settled] when the browser closed it on purpose, which it does once it knows how it ended. */
    suspend fun leave(connection: LiveConnection, settled: Boolean) = turn.withLock {
        val userId = connection.userId
        // Another connection may have taken its place
        if (connections[userId] !== connection) return@withLock
        connections.remove(userId)
        if (isOver) {
            if (settled) forget(userId)
        } else {
            waitFor(userId)
            left(userId)
        }
    }

    suspend fun receive(connection: LiveConnection, command: LiveCommand) = turn.withLock {
        if (!isOver && connections[connection.userId] === connection) received(connection.userId, command)
    }

    /** Ends it from outside. [by] is who caused it, if it was one of the players. */
    suspend fun close(by: Long?) = turn.withLock { if (!isOver) abandoned(by) }

    /** Someone is connected, for the first time or again. */
    protected abstract suspend fun joined(userId: Long)

    /** Someone lost the connection, and may be back. */
    protected abstract suspend fun left(userId: Long)

    protected abstract suspend fun received(userId: Long, command: LiveCommand)

    /** [userId] did not come back in time, or it was closed from outside. It has to [end]. */
    protected abstract suspend fun abandoned(userId: Long?)

    /** Called once, when it is over. */
    protected abstract fun ended()

    protected fun isConnected(userId: Long): Boolean = userId in connections

    protected val everyoneConnected: Boolean get() = connections.keys.containsAll(players)

    /** [block] in its turn, for what happens by itself, like the end of a wait. Nothing once it is over. */
    protected suspend fun alone(block: suspend () -> Unit) = turn.withLock { if (!isOver) block() }

    protected fun tell(userId: Long, event: LiveEvent) {
        connections[userId]?.tell(event)
    }

    /**
     * It is over. Each one is told [how] it ended, even if they are not connected right now and come
     * back in time, but not the one who [left].
     */
    protected fun end(how: Map<Long, LiveEvent>, left: Long? = null) {
        isOver = true
        absences.values.forEach { it.cancel() }
        absences.clear()
        endings += how
        awaited = how.keys - setOfNotNull(left)
        how.forEach { (userId, event) -> tell(userId, event) }
        ended()
        scope.launch {
            delay(back)
            turn.withLock {
                awaited = emptySet()
                connections.values.forEach { it.close() }
            }
        }
    }

    private fun forget(userId: Long) {
        awaited = awaited - userId
    }

    private fun waitFor(userId: Long) {
        absences[userId] = scope.launch {
            delay(back)
            turn.withLock { if (!isOver && !isConnected(userId)) abandoned(userId) }
        }
    }
}
