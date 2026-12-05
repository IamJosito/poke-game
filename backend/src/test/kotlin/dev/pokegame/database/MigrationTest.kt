package dev.pokegame.database

import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.startPostgres
import javax.sql.DataSource
import kotlin.test.Test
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
