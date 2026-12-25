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

/** The tab of who does not say it. */
const val NO_TAB = ""

/** Tabs of a user whose activity is known at once: far more than anyone has on screen. */
private const val MAX_TABS = 20

/**
 * An open notice stream: [signals] receives a value when there is something to tell it, and is
 * closed when its session ends. [sessionKey] is the hash of the session token, never the token, and
 * [tab] the name that the browser tab gives itself, if any.
 */
class NoticeConnection internal constructor(val userId: Long, val sessionKey: String, val tab: String = NO_TAB) {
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
 * [offlineAfter] ago. The waits run in [scope]. And what each of them is doing, as their tabs say.
 */
class NoticeHub(
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
    private val offlineAfter: Duration = OFFLINE_AFTER,
) : SessionEndListener {
    private val connections = ConcurrentHashMap<Long, UserStreams>()

    /**
     * What each tab of each user is doing. Apart from the streams: a tab may say it a moment before
     * its own is registered, and saying it does not make anyone be online. The maps never change.
     */
    private val activities = ConcurrentHashMap<Long, Map<String, PlayerActivity>>()

    /** Called with a user when they come online or go offline. */
    @Volatile
    var presenceChanged: (Long) -> Unit = {}

    /** Called with a user who is online when what their friends see them doing changes. */
    @Volatile
    var activityChanged: (Long) -> Unit = {}

    fun register(userId: Long, sessionKey: String, tab: String = NO_TAB): NoticeConnection {
        val connection = NoticeConnection(userId, sessionKey, tab)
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
        scope.launch {
            delay(offlineAfter)
            departure?.let { leave(userId, it) }
            forget(userId, connection.tab)
        }
    }

    /** What [userId] is doing: the first activity of all their tabs. Null when offline or in any other screen. */
    fun activityOf(userId: Long): PlayerActivity? =
        if (isOnline(userId)) activities[userId]?.values?.minOrNull() else null

    /** [tab] of [userId] shows [activity], or any other screen when it is null. */
    fun setActivity(userId: Long, tab: String, activity: PlayerActivity?) {
        change(userId) { tabs ->
            when {
                activity == null -> tabs - tab
                tab in tabs || tabs.size < MAX_TABS -> tabs + (tab to activity)
                else -> tabs
            }
        }
        // Its stream opens at any moment. If it never does, nothing else would forget it
        if (activity != null && !hasStream(userId, tab)) {
            scope.launch {
                delay(offlineAfter)
                forget(userId, tab)
            }
        }
    }

    /** The activity of [tab] goes, unless it opened another stream. */
    private fun forget(userId: Long, tab: String) {
        if (!hasStream(userId, tab)) change(userId) { it - tab }
    }

    private fun hasStream(userId: Long, tab: String) = connections[userId]?.open?.any { it.tab == tab } ?: false

    private fun change(userId: Long, update: (Map<String, PlayerActivity>) -> Map<String, PlayerActivity>) {
        var changed = false
        activities.compute(userId) { _, before ->
            val after = update(before.orEmpty())
            changed = before?.values?.minOrNull() != after.values.minOrNull()
            after.ifEmpty { null }
        }
        if (changed && isOnline(userId)) activityChanged(userId)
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
