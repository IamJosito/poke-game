package dev.pokegame.auth

import dev.pokegame.sessions.SessionToken
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.testEmailHasher
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.server.testing.ApplicationTestBuilder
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
        val exchanges = listOf(
            exchange("register", "register", registration()),
            exchange("same username", "register", registration(username = "ASH", email = "other@example.com")),
            exchange("same email", "register", registration(username = "misty", email = "ASH@example.com")),
            exchange("login", "login", login()),
            exchange("login ignoring case", "login", login(username = "ASH")),
            exchange("wrong password", "login", login(password = "wrong-password")),
            exchange("too long password", "login", login(password = "a".repeat(73))),
            exchange("unknown user", "login", login(username = "gary")),
        )

        assertMatchesSnapshot("auth-register-and-login", exchanges.joinToString("\n"))
    }

    @Test
    fun `invalid registrations are rejected`() = withApi {
        val exchanges = listOf(
            exchange("short username", "register", registration(username = "as")),
            exchange("username with symbols", "register", registration(username = "local-player")),
            exchange("invalid email", "register", registration(email = "ash")),
            exchange("too long email", "register", registration(email = "a".repeat(250) + "@example.com")),
            exchange("short password", "register", registration(password = "1234567")),
            exchange("too long password", "register", registration(password = "ñ".repeat(37))),
            exchange("missing fields", "register", "{}"),
        )

        assertMatchesSnapshot("auth-invalid-registration", exchanges.joinToString("\n"))
    }

    @Test
    fun `a session identifies its user until logout`() = withApi {
        val token = registerAndGetToken("ash")
        val otherDevice = postJson("/api/auth/login", login()).bodyAsText().let { tokenOf(it) }

        val exchanges = listOf(
            "me" to client.get("/api/auth/me") { bearerAuth(token) }.describe(),
            "me without token" to client.get("/api/auth/me").describe(),
            "me with unknown token" to client.get("/api/auth/me") { bearerAuth("not-a-token") }.describe(),
            "me with another scheme" to client.get("/api/auth/me") {
                header(HttpHeaders.Authorization, "Basic $token")
            }.describe(),
            "logout" to client.post("/api/auth/logout") { bearerAuth(token) }.describe(),
            "me after logout" to client.get("/api/auth/me") { bearerAuth(token) }.describe(),
            "logout again" to client.post("/api/auth/logout") { bearerAuth(token) }.describe(),
            "logout without token" to client.post("/api/auth/logout").describe(),
            "me on another device" to client.get("/api/auth/me") { bearerAuth(otherDevice) }.describe(),
        )

        assertMatchesSnapshot(
            "auth-sessions",
            exchanges.joinToString("\n") { (name, result) -> "$name -> $result" },
        )
    }

    @Test
    fun `expired sessions are refused and cleaned up on the next login`() = withApi { dataSource ->
        val token = registerAndGetToken("ash")
        dataSource.execute("UPDATE sessions SET expires_at = now() - INTERVAL '1 second'")

        assertEquals(401, client.get("/api/auth/me") { bearerAuth(token) }.status.value)

        postJson("/api/auth/login", login())
        assertEquals("1", dataSource.queryValue("SELECT count(*) FROM sessions"))
    }

    @Test
    fun `neither the password, the email nor the token reach the database`() = withApi { dataSource ->
        val token = registerAndGetToken("ash")

        val user = dataSource.queryValue("SELECT users::text FROM users")
        assertFalse(PASSWORD in user)
        assertFalse("ash@example.com" in user)
        assertTrue(user.contains("$2a$12$"))
        assertTrue(testEmailHasher.hash("ash@example.com") in user)

        val session = dataSource.queryValue("SELECT sessions::text FROM sessions")
        assertFalse(token in session)
        assertTrue(SessionToken.hash(token) in session)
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

    private fun tokenOf(body: String) = checkNotNull(Regex(""""token":"([^"]+)"""").find(body)).groupValues[1]

    private suspend fun ApplicationTestBuilder.exchange(name: String, endpoint: String, body: String): String =
        "$name -> ${postJson("/api/auth/$endpoint", body).describe()}"

    private fun DataSource.execute(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.executeUpdate(sql) } }
    }

    private fun DataSource.queryValue(sql: String): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(sql)
            check(rows.next())
            rows.getString(1)
        }
    }
}
