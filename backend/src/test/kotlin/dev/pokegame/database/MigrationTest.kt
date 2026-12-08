package dev.pokegame.database

import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.startPostgres
import org.flywaydb.core.Flyway
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class MigrationTest {
    @Test
    fun `migrations create the expected schema`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)

            assertMatchesSnapshot("schema", postgres.postgresDatabase.describeSchema())
        }
    }

    @Test
    fun `usernames are unique regardless of case`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)
            postgres.postgresDatabase.insertUser("Ash", "first-hash")

            assertFailsWith<java.sql.SQLException> {
                postgres.postgresDatabase.insertUser("ash", "second-hash")
            }
        }
    }

    @Test
    fun `an email belongs to a single user`() {
        startPostgres().use { postgres ->
            migrate(postgres.postgresDatabase)
            postgres.postgresDatabase.insertUser("Ash", "same-hash")

            assertFailsWith<java.sql.SQLException> {
                postgres.postgresDatabase.insertUser("Misty", "same-hash")
            }
        }
    }

    @Test
    fun `the shared local player and its captures are removed`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("2").load().migrate()
            database.execute(
                "INSERT INTO users (username, password_hash) VALUES ('local-player', '!')",
                "INSERT INTO users (username, email_hash, password_hash) VALUES ('ash', 'hash', 'hash')",
                "INSERT INTO captured_pokemons (user_id, pokemon_id) SELECT id, 25 FROM users",
            )

            migrate(database)

            assertEquals(
                listOf("ash 25"),
                database.queryRows(
                    "SELECT username || ' ' || pokemon_id FROM users JOIN pokemon_copies ON users.id = user_id",
                ),
            )
        }
    }

    @Test
    fun `users from before the themes wear none, which is kanto`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            Flyway.configure().dataSource(database).target("16").load().migrate()
            database.insertUser("Ash", "hash")

            migrate(database)

            assertEquals(listOf("Ash null"), database.queryRows("SELECT username || ' ' || COALESCE(theme, 'null') FROM users"))
        }
    }

    @Test
    fun `sessions expire after 30 days`() {
        startPostgres().use { postgres ->
            val database = postgres.postgresDatabase
            migrate(database)
            database.insertUser("Ash", "hash")
            database.execute("INSERT INTO sessions (user_id, token_hash) SELECT id, 'token-hash' FROM users")

            assertEquals(
                listOf("30 days"),
                database.queryRows("SELECT (expires_at - created_at)::text FROM sessions"),
            )
        }
    }

    private fun DataSource.execute(vararg statements: String) {
        connection.use { connection ->
            connection.createStatement().use { statement -> statements.forEach { statement.executeUpdate(it) } }
        }
    }

    private fun DataSource.queryRows(sql: String): List<String> = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(sql)
            buildList { while (rows.next()) add(rows.getString(1)) }
        }
    }

    private fun DataSource.insertUser(username: String, emailHash: String) {
        connection.use { connection ->
            connection.prepareStatement(
                "INSERT INTO users (username, email_hash, password_hash) VALUES (?, ?, 'hash')",
            ).use { statement ->
                statement.setString(1, username)
                statement.setString(2, emailHash)
                statement.executeUpdate()
            }
        }
    }

    private fun DataSource.describeSchema(): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(
                """
                SELECT table_name, column_name, data_type, is_nullable
                FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name <> 'flyway_schema_history'
                ORDER BY table_name, ordinal_position
                """.trimIndent(),
            )
            buildList {
                while (rows.next()) {
                    val nullable = if (rows.getString("is_nullable") == "YES") "null" else "not null"
                    add(
                        "${rows.getString("table_name")}.${rows.getString("column_name")} " +
                            "${rows.getString("data_type")} $nullable",
                    )
                }
            }.joinToString("\n")
        }
    }
}
