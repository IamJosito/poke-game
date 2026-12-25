package dev.pokegame.friends

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.notices.NoticeHub
import dev.pokegame.notices.PlayerActivity
import dev.pokegame.support.TestClock
import dev.pokegame.support.startMigratedPostgres
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.withTimeout
import org.jetbrains.exposed.v1.jdbc.Database
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds

class FriendPresenceTest {
    @Test
    fun `going offline is when someone was last seen, saved before their friends are told`() {
        val clock = TestClock()
        startMigratedPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                val insert = """
                    INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'a', 'x'), ('brock', 'b', 'x');
                    INSERT INTO friendships (user_id, friend_id, created_at) VALUES (1, 2, now()), (2, 1, now());
                """
                dataSource.connection.use { connection -> connection.createStatement().use { it.execute(insert) } }
                val database = Database.connect(dataSource)
                val friends = FriendRepository(database, clock)
                testApplication {
                    lateinit var hub: NoticeHub
                    application {
                        hub = NoticeHub(this, offlineAfter = 50.milliseconds)
                        val trades = LiveTrades(friends, OfferRepository(database), hub, this)
                        val battles = LiveBattles(
                            friends,
                            FriendTeamRepository(database),
                            FriendBattleRepository(database),
                            trades,
                            hub,
                            this,
                        )
                        tellFriendsOfPresence(hub, friends, trades, battles)
                    }
                    startApplication()
                    val ash = hub.register(1, "ash", "one")
                    withTimeout(20.seconds) {
                        val brock = hub.register(2, "brock", "one")
                        ash.signals.receive()
                        assertEquals(emptyMap(), friends.lastSeen(1))

                        hub.setActivity(2, "one", PlayerActivity.STORY)
                        ash.signals.receive()
                        assertEquals(emptyMap(), friends.lastSeen(1))

                        hub.unregister(brock)
                        ash.signals.receive()
                        assertEquals(mapOf(2L to clock.instant()), friends.lastSeen(1))
                    }
                }
            }
        }
    }
}
