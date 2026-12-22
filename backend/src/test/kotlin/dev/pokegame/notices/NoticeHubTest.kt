package dev.pokegame.notices

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTime

@OptIn(ExperimentalCoroutinesApi::class)
class NoticeHubTest {
    @Test
    fun `a notice reaches every stream of its user and no one else`() {
        val hub = NoticeHub()
        val phone = hub.register(1, "phone")
        val laptop = hub.register(1, "laptop")
        val other = hub.register(2, "other")

        hub.notify(1)

        assertTrue(phone.signals.tryReceive().isSuccess)
        assertTrue(laptop.signals.tryReceive().isSuccess)
        assertTrue(other.signals.tryReceive().isFailure)
        assertEquals(2, hub.openStreams(1))
    }

    @Test
    fun `several notices before the stream reads are one signal`() {
        val hub = NoticeHub()
        val connection = hub.register(1, "phone")

        hub.notify(1)
        hub.notify(1)

        assertTrue(connection.signals.tryReceive().isSuccess)
        assertTrue(connection.signals.tryReceive().isFailure)
    }

    @Test
    fun `nothing reaches a stream once unregistered`() {
        val hub = NoticeHub()
        val connection = hub.register(1, "phone")

        hub.unregister(connection)
        hub.notify(1)

        assertEquals(0, hub.openStreams(1))
        assertTrue(connection.signals.tryReceive().isClosed)
        // Unregistering twice is harmless
        hub.unregister(connection)
        assertEquals(0, hub.openStreams(1))
    }

    @Test
    fun `logging out closes the streams of that session only`() {
        val hub = NoticeHub()
        val phone = hub.register(1, "phone")
        val laptop = hub.register(1, "laptop")

        hub.sessionEnded("phone")

        assertTrue(phone.signals.tryReceive().isClosed)
        assertTrue(!laptop.signals.tryReceive().isClosed)
    }

    @Test
    fun `logging out the other devices keeps the streams of the current one`() {
        val hub = NoticeHub()
        val phone = hub.register(1, "phone")
        val laptop = hub.register(1, "laptop")
        val other = hub.register(2, "other")

        hub.userSessionsEnded(1, "laptop")

        assertTrue(phone.signals.tryReceive().isClosed)
        assertTrue(!laptop.signals.tryReceive().isClosed)
        assertTrue(!other.signals.tryReceive().isClosed)

        hub.userSessionsEnded(1, null)
        assertTrue(laptop.signals.tryReceive().isClosed)
    }

    @Test
    fun `the stream pings, writes an event per notice and ends when the session logs out`() = runBlocking {
        val hub = NoticeHub()
        val connection = hub.register(1, "phone")
        val written = Channel<String>(Channel.UNLIMITED)

        val stream = async { streamNotices(connection, 1.minutes, ping = 50.milliseconds) { written.send(it) } }

        withTimeout(5.seconds) {
            assertEquals(PING_LINE, written.receive())
            hub.notify(1)
            // Pings may come in between; the event must come
            var line = written.receive()
            while (line == PING_LINE) line = written.receive()
            assertEquals("event: notice\ndata: {}\n\n", line)
            assertEquals(": ping\n\n", written.receive())

            hub.sessionEnded("phone")
            stream.await()
        }
    }

    @Test
    fun `a change of prices reaches every user, along with a notice still to tell`() = runBlocking {
        val hub = NoticeHub()
        val connection = hub.register(1, "phone")
        val other = hub.register(2, "other")
        val written = Channel<String>(Channel.UNLIMITED)

        hub.notify(1)
        hub.pricesChanged()

        assertTrue(other.signals.tryReceive().isSuccess)
        val stream = async { streamNotices(connection, 1.minutes) { written.send(it) } }
        withTimeout(5.seconds) {
            assertEquals(PING_LINE, written.receive())
            assertEquals("event: notice\ndata: {}\n\n", written.receive())
            assertEquals("event: prices\ndata: {}\n\n", written.receive())
            hub.sessionEnded("phone")
            stream.await()
        }
    }

    @Test
    fun `the stream ends when the session expires`() = runBlocking {
        val connection = NoticeHub().register(1, "phone")
        val written = mutableListOf<String>()

        val took = measureTime {
            withTimeout(5.seconds) {
                streamNotices(connection, 600.milliseconds, ping = 50.milliseconds) { written.add(it) }
            }
        }

        assertTrue(took >= 600.milliseconds, "took $took")
        assertTrue(written.all { it == PING_LINE })
        assertTrue(written.size >= 2, "pings: ${written.size}")
    }

    @Test
    fun `an expired session gets a ping and nothing else`() = runBlocking {
        val connection = NoticeHub().register(1, "phone")
        val written = mutableListOf<String>()

        streamNotices(connection, (-1).seconds) { written.add(it) }

        assertEquals(listOf(PING_LINE), written)
    }

    @Test
    fun `a user is online from the first stream, and only then it is told`() {
        val hub = NoticeHub()
        val changes = mutableListOf<Long>()
        hub.presenceChanged = { changes.add(it) }
        assertFalse(hub.isOnline(1))

        hub.register(1, "phone")
        hub.register(1, "laptop")

        assertTrue(hub.isOnline(1))
        assertFalse(hub.isOnline(2))
        assertEquals(listOf(1L), changes)
    }

    @Test
    fun `a user is offline a while after closing the last stream`() = runTest {
        val hub = NoticeHub(backgroundScope)
        val changes = mutableListOf<Long>()
        val phone = hub.register(1, "phone")
        val laptop = hub.register(1, "laptop")
        hub.presenceChanged = { changes.add(it) }

        // The other tab is enough
        hub.unregister(phone)
        advanceTimeBy(1.minutes)
        assertTrue(hub.isOnline(1))

        hub.unregister(laptop)
        advanceTimeBy(OFFLINE_AFTER)
        assertTrue(hub.isOnline(1))
        assertEquals(emptyList(), changes)
        runCurrent()
        assertFalse(hub.isOnline(1))
        assertEquals(listOf(1L), changes)
    }

    @Test
    fun `opening another stream in time changes nothing, and the wait starts over`() = runTest {
        val hub = NoticeHub(backgroundScope)
        val first = hub.register(1, "phone")
        val changes = mutableListOf<Long>()
        hub.presenceChanged = { changes.add(it) }

        hub.unregister(first)
        advanceTimeBy(10.seconds)
        val second = hub.register(1, "phone")
        advanceTimeBy(1.seconds)
        hub.unregister(second)
        // The first wait ends here, but it is not the last one
        advanceTimeBy(10.seconds)
        assertTrue(hub.isOnline(1))
        assertEquals(emptyList(), changes)

        advanceTimeBy(6.seconds)
        assertFalse(hub.isOnline(1))
        assertEquals(listOf(1L), changes)
    }

    @Test
    fun `a change of friends reaches the streams of those users only`() = runBlocking {
        val hub = NoticeHub()
        val connection = hub.register(1, "phone")
        val other = hub.register(2, "other")
        val written = Channel<String>(Channel.UNLIMITED)

        // Whoever is not connected is skipped
        hub.friendsChanged(1, 3)

        assertTrue(other.signals.tryReceive().isFailure)
        val stream = async { streamNotices(connection, 1.minutes) { written.send(it) } }
        withTimeout(5.seconds) {
            assertEquals(PING_LINE, written.receive())
            assertEquals("event: friends\ndata: {}\n\n", written.receive())
            hub.sessionEnded("phone")
            stream.await()
        }
    }
}
