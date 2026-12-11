package dev.pokegame.health

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startOwnPostgres
import dev.pokegame.support.TestMailbox
import dev.pokegame.support.testCodes
import dev.pokegame.support.testEmailHasher
import dev.pokegame.support.testGuestWallets
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import kotlin.test.Test
import kotlin.test.assertEquals

class HealthRoutesTest {
    @Test
    fun `health answers without a database`() {
        val postgres = startOwnPostgres()
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            postgres.close()

            testApplication {
                application { configureApi(dataSource, testEmailHasher, testGuestWallets, TestMailbox(), testCodes) }

                val response = client.get("/health")

                assertEquals(HttpStatusCode.OK, response.status)
                assertEquals("""
                    {"status":"ok"}
                """.trimIndent(), response.bodyAsText())
            }
        }
    }

    @Test
    fun `database health returns 503 when the database goes away`() {
        val postgres = startOwnPostgres()
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            dataSource.connectionTimeout = 500
            postgres.close()

            testApplication {
                application { configureApi(dataSource, testEmailHasher, testGuestWallets, TestMailbox(), testCodes) }

                val response = client.get("/health/db")

                assertEquals(HttpStatusCode.ServiceUnavailable, response.status)
                assertEquals("""
                    {"status":"degraded","database":"down"}
                """.trimIndent(), response.bodyAsText())
            }
        }
    }
}
