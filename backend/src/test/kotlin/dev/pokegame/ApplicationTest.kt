package dev.pokegame

import dev.pokegame.support.TEST_EMAIL_HASH_KEY
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.postJson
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
        withModule("email.required" to "false") {
            val response = client.get("/health/db")

            assertEquals(HttpStatusCode.OK, response.status)
            assertMatchesSnapshot("health-up", response.bodyAsText())
        }
    }

    @Test
    fun `module writes the codes to the log when Brevo is not configured outside production`() {
        withModule {
            assertEquals(HttpStatusCode.Accepted, postJson("/api/auth/register", registration()).status)
        }
    }

    @Test
    fun `module refuses to register in production when Brevo is not configured`() {
        withModule("email.required" to "true", "email.brevoApiKey" to "") {
            assertEquals(
                """503 {"error":"email is not available, try again later"}""",
                postJson("/api/auth/register", registration()).describe(),
            )
        }
    }

    private fun registration() =
        """{"username":"ash","email":"ash@example.com","password":"$TEST_PASSWORD"}"""

    private fun withModule(
        vararg email: Pair<String, String>,
        block: suspend io.ktor.server.testing.ApplicationTestBuilder.() -> Unit,
    ) {
        startPostgres().use { postgres ->
            testApplication {
                environment {
                    config = MapApplicationConfig(
                        "database.url" to postgres.jdbcUrl(),
                        "database.user" to "postgres",
                        "database.password" to "postgres",
                        "security.emailHashKey" to TEST_EMAIL_HASH_KEY,
                        *email,
                    )
                }
                application { module() }
                block()
            }
        }
    }
}
