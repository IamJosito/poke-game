package dev.pokegame.database

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.support.startPostgres
import java.sql.Connection
import kotlin.test.assertEquals
import kotlin.test.Test

class DatabaseFactoryTest {
    @Test
    fun `queries work again after the server drops the connections`() {
        startPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { pool ->
                pool.connection.use { it.queryOne("SELECT 'before'") }
                // What a suspended or restarted database does to the connections the pool holds
                postgres.postgresDatabase.connection.use {
                    it.queryOne(
                        "SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity " +
                            "WHERE datname = current_database() AND pid <> pg_backend_pid()",
                    )
                }
                // The pool skips the check on connections used in the last half second
                Thread.sleep(1_000)

                val answer = pool.connection.use { it.queryOne("SELECT 'after'") }

                assertEquals("after", answer)
            }
        }
    }

    @Test
    fun `the pool lets an idle database suspend`() {
        startPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { pool ->
                assertEquals(
                    """
                        maximumPoolSize=10
                        minimumIdle=0
                        idleTimeoutMs=60000
                        keepaliveTimeMs=0
                        socketTimeoutSeconds=30
                    """.trimIndent(),
                    """
                    maximumPoolSize=${pool.maximumPoolSize}
                    minimumIdle=${pool.minimumIdle}
                    idleTimeoutMs=${pool.idleTimeout}
                    keepaliveTimeMs=${pool.keepaliveTime}
                    socketTimeoutSeconds=${pool.dataSourceProperties["socketTimeout"]}
                    """.trimIndent(),
                )
            }
        }
    }
}

private fun Connection.queryOne(sql: String): String = createStatement().use { statement ->
    statement.executeQuery(sql).use { result ->
        check(result.next())
        result.getString(1)
    }
}
