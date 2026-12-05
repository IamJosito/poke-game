package dev.pokegame.auth

import dev.pokegame.config.DatabaseConfig
import dev.pokegame.configureApi
import dev.pokegame.database.createDataSource
import dev.pokegame.database.migrate
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.jdbcUrl
import dev.pokegame.support.startPostgres
import dev.pokegame.support.testEmailHasher
import io.ktor.client.request.post
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import io.ktor.server.testing.testApplication
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private const val PASSWORD = "pikachu-1234"

class AuthRoutesTest {
    @Test
    fun `users register once and log in with their password`() = withApi {
        // The local player exists once something has been captured
        client.put("/api/captures/25")

        val exchanges = listOf(
            exchange("register", "register", registration()),
            exchange("same username", "register", registration(username = "ASH", email = "other@example.com")),
            exchange("same email", "register", registration(username = "misty", email = "ASH@example.com")),
            exchange("login", "login", login()),
            exchange("login ignoring case", "login", login(username = "ASH")),
            exchange("wrong password", "login", login(password = "wrong-password")),
            exchange("too long password", "login", login(password = "a".repeat(73))),
            exchange("unknown user", "login", login(username = "gary")),
            exchange("local player", "login", login(username = "local-player", password = "!")),
        )

        assertMatchesSnapshot("auth-register-and-login", exchanges.joinToString("\n"))
    }

    @Test
    fun `invalid registrations are rejected`() = withApi {
        val exchanges = listOf(
            exchange("short username", "register", registration(username = "as")),
            exchange("reserved username", "register", registration(username = "local-player")),
            exchange("invalid email", "register", registration(email = "ash")),
            exchange("too long email", "register", registration(email = "a".repeat(250) + "@example.com")),
            exchange("short password", "register", registration(password = "1234567")),
            exchange("too long password", "register", registration(password = "ñ".repeat(37))),
            exchange("missing fields", "register", "{}"),
        )

        assertMatchesSnapshot("auth-invalid-registration", exchanges.joinToString("\n"))
    }

    @Test
    fun `neither the password nor the email reach the database`() = withApi { dataSource ->
        exchange("register", "register", registration())

        val row = dataSource.userRow()

        assertFalse(PASSWORD in row)
        assertFalse("ash@example.com" in row)
        assertTrue(row.contains("$2a$12$"))
        assertTrue(testEmailHasher.hash("ash@example.com") in row)
    }

    @Test
    fun `email hashes depend on the key and not on case or spaces`() {
        val hash = testEmailHasher.hash("ash@example.com")

        assertEquals(hash, testEmailHasher.hash("  Ash@Example.com "))
        assertFalse(hash == EmailHasher("another-email-hash-key-0123456789").hash("ash@example.com"))
    }

    @Test
    fun `short email hash keys are refused`() {
        assertFailsWith<IllegalArgumentException> { EmailHasher("too-short") }
    }

    private fun registration(
        username: String = "ash",
        email: String = "ash@example.com",
        password: String = PASSWORD,
    ) = """{"username":"$username","email":"$email","password":"$password"}"""

    private fun login(username: String = "ash", password: String = PASSWORD) =
        """{"username":"$username","password":"$password"}"""

    private suspend fun ApplicationTestBuilder.exchange(name: String, endpoint: String, body: String): String {
        val response = client.post("/api/auth/$endpoint") {
            contentType(ContentType.Application.Json)
            setBody(body)
        }
        return "$name -> ${response.status.value} ${response.bodyAsText()}".trimEnd()
    }

    private fun DataSource.userRow(): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery("SELECT users::text FROM users")
            check(rows.next())
            rows.getString(1)
        }
    }

    private fun withApi(block: suspend ApplicationTestBuilder.(DataSource) -> Unit) {
        startPostgres().use { postgres ->
            createDataSource(DatabaseConfig(postgres.jdbcUrl(), "postgres", "postgres")).use { dataSource ->
                migrate(dataSource)
                testApplication {
                    application { configureApi(dataSource, testEmailHasher) }
                    block(dataSource)
                }
            }
        }
    }
}
