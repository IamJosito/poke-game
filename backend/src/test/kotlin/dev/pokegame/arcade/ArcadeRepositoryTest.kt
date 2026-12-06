package dev.pokegame.arcade

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startPostgres
import org.jetbrains.exposed.v1.jdbc.Database
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ArcadeRepositoryTest {
    @Test
    fun `the top is cut at its size and the user is placed even outside it`() = withRepository { arcade, ids ->
        // user-1 has one capture, user-2 two, and so on
        ids.forEachIndexed { index, id -> repeat(index + 1) { arcade.registerCapture(id) } }

        val top = arcade.top(3)
        val last = arcade.standing(ids.first())

        assertMatchesSnapshot(
            "arcade-repository-top",
            (top + listOfNotNull(last)).joinToString("\n") { "${it.rank} ${it.username} ${it.captures}" },
        )
    }

    @Test
    fun `a ranking can be limited to some users, as one among friends would be`() = withRepository { arcade, ids ->
        ids.forEachIndexed { index, id -> repeat(index + 1) { arcade.registerCapture(id) } }
        val among = setOf(ids[0], ids[2], ids[4])

        assertEquals(listOf("user-5", "user-3", "user-1"), arcade.top(20, among).map { it.username })
        assertEquals(2, arcade.standing(ids[2], among)?.rank)
        assertNull(arcade.standing(ids[1], among))
        assertEquals(emptyList(), arcade.top(20, emptySet()))
    }

    private fun withRepository(block: suspend (ArcadeRepository, List<Long>) -> Unit) {
        startPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                migrate(dataSource)
                val ids = dataSource.insertUsers(5)
                kotlinx.coroutines.runBlocking { block(ArcadeRepository(Database.connect(dataSource)), ids) }
            }
        }
    }

    private fun DataSource.insertUsers(count: Int): List<Long> = connection.use { connection ->
        (1..count).map { number ->
            connection.prepareStatement(
                "INSERT INTO users (username, email_hash, password_hash) VALUES (?, ?, 'hash') RETURNING id",
            ).use { statement ->
                statement.setString(1, "user-$number")
                statement.setString(2, "hash-$number")
                statement.executeQuery().use { rows ->
                    rows.next()
                    rows.getLong(1)
                }
            }
        }
    }
}
