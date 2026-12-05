package dev.pokegame

import dev.pokegame.support.TEST_EMAIL_HASH_KEY
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startPostgres
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpStatusCode
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.testing.testApplication
import kotlin.test.Test
import kotlin.test.assertEquals

class ApplicationTest {
    @Test
    fun `module migrates the database and reports it as healthy`() {
        startPostgres().use { postgres ->
            testApplication {
                environment {
                    config = MapApplicationConfig(
                        "database.url" to postgres.jdbcUrl(),
                        "database.user" to "postgres",
                        "database.password" to "postgres",
                        "security.emailHashKey" to TEST_EMAIL_HASH_KEY,
                    )
                }
                application { module() }

                val response = client.get("/health/db")

                assertEquals(HttpStatusCode.OK, response.status)
                assertMatchesSnapshot("health-up", response.bodyAsText())
            }
        }
    }
}
