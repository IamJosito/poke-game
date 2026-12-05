package dev.pokegame.health

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startPostgres
import dev.pokegame.support.testEmailHasher
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.testing.testApplication
import kotlin.test.Test
import kotlin.test.assertEquals

class HealthRoutesTest {
    @Test
    fun `health returns 503 when the database goes away`() {
        val postgres = startPostgres()
        createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
            dataSource.connectionTimeout = 500
            postgres.close()

            testApplication {
                application { configureApi(dataSource, testEmailHasher) }

                val response = client.get("/health")

                assertEquals(HttpStatusCode.ServiceUnavailable, response.status)
                assertMatchesSnapshot("health-down", response.bodyAsText())
            }
        }
    }
}
