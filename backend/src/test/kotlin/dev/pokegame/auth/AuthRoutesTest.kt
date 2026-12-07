package dev.pokegame.auth

import dev.pokegame.email.Email
import dev.pokegame.email.EmailFailedException
import dev.pokegame.email.EmailQuotaException
import dev.pokegame.email.EmailUnavailableException
import dev.pokegame.sessions.SessionToken
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.TestMailbox
import dev.pokegame.support.assertMatchesSnapshot
import dev.pokegame.support.describe
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.testEmailHasher
import dev.pokegame.support.valueOf
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.statement.bodyAsText
import io.ktor.http.HttpHeaders
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AuthRoutesTest {
    private val clock = TestClock()
    private val mailbox = TestMailbox()
    private val log = mutableListOf<String>()

    @Test
    fun `a registration becomes an account with the right code`() = withApi(clock, mailbox) {
        val token = register("ash")
        verify("wrong code", token, wrongCode(code("ash")))
        verify("right code", token, code("ash"))
        verify("same code again", token, code("ash"))
        record("login", postJson("/api/auth/login", login()).describe())
        register("same username", username = "ASH", email = "other@example.com")

        assertMatchesSnapshot("auth-register-and-verify", transcript())
    }

    @Test
    fun `a code expires after ten minutes and frees the username`() = withApi(clock, mailbox) {
        val token = register("ash")
        clock.advance(Duration.ofMinutes(10))

        verify("verify after ten minutes", token, code("ash"))
        resend("resend after ten minutes", token)
        register("same username, another email", email = "other@example.com")

        assertMatchesSnapshot("auth-code-expired", transcript())
    }

    @Test
    fun `five wrong codes use up the code until a new one is sent`() = withApi(clock, mailbox) {
        val token = register("ash")
        repeat(MAX_CODE_ATTEMPTS) { verify("wrong code ${it + 1}", token, wrongCode(code("ash"))) }
        verify("right code after five wrong ones", token, code("ash"))
        clock.advance(Duration.ofSeconds(60))
        resend("resend", token)
        verify("new code", token, code("ash"))

        assertMatchesSnapshot("auth-code-attempts", transcript())
    }

    @Test
    fun `a new code replaces the previous one, once a minute and five times an hour`() = withApi(clock, mailbox) {
        val token = register("ash")
        val firstCode = code("ash")
        resend("resend at once", token)
        clock.advance(Duration.ofSeconds(59))
        resend("resend after 59 seconds", token)
        clock.advance(Duration.ofSeconds(1))
        resend("resend after a minute", token)
        resend("resend with another email", token, email = "other@example.com")
        verify("first code", token, firstCode)
        repeat(3) {
            clock.advance(Duration.ofSeconds(60))
            resend("resend ${it + 3}", token)
        }
        clock.advance(Duration.ofSeconds(60))
        resend("sixth email in an hour", token)
        verify("last code", token, code("ash"))

        assertEquals(5, mailbox.sent.size)
        assertMatchesSnapshot("auth-code-resend", transcript())
    }

    @Test
    fun `an email with an account gets a notice and the same answer`() = withApi(clock, mailbox) {
        registerAndGetToken("ash")
        mailbox.sent.clear()
        clock.advance(Duration.ofMinutes(1))

        val token = register("misty", email = "ASH@example.com")
        verify("any code", token, "123456")
        clock.advance(Duration.ofMinutes(1))
        resend("resend", token, email = "ASH@example.com")
        repeat(MAX_CODE_ATTEMPTS) { verify("another code", token, "65432$it") }
        verify("after five codes", token, "000000")

        assertMatchesSnapshot("auth-email-registered", transcript())
    }

    @Test
    fun `a username stays reserved while its registration waits`() = withApi(clock, mailbox) {
        val first = register("brock")
        register("same username, another email", username = "BROCK", email = "other@example.com")
        clock.advance(Duration.ofMinutes(1))
        val second = register("same username and email again", username = "brock")
        verify("first registration", first, code("brock"))
        verify("second registration", second, code("brock"))

        assertMatchesSnapshot("auth-username-reserved", transcript())
    }

    @Test
    fun `emails go in the language of the app`() = withApi(clock, mailbox) {
        val token = register("ash", language = "es")
        clock.advance(Duration.ofMinutes(1))
        resend("resend in English", token, language = "en")
        registerAndGetToken("misty")
        clock.advance(Duration.ofMinutes(1))
        register("registered email in Spanish", username = "gary", email = "misty@example.com", language = "es")

        assertMatchesSnapshot("auth-emails", mailbox.sent.joinToString("\n\n---\n\n") { it.describe() })
    }

    @Test
    fun `an email that cannot be sent leaves nothing behind`() = withApi(clock, mailbox) {
        mailbox.failure = EmailQuotaException("no credits")
        register("daily quota used up")
        mailbox.failure = EmailFailedException("unreachable")
        register("provider unreachable")
        mailbox.failure = EmailUnavailableException("not configured")
        register("no provider configured")
        mailbox.failure = null
        val token = register("sent at last")
        verify("verify", token, code("ash"))

        assertMatchesSnapshot("auth-email-failures", transcript())
    }

    @Test
    fun `invalid registrations are rejected`() = withApi(clock, mailbox) {
        register("short username", username = "as")
        register("username with symbols", username = "local-player")
        register("invalid email", email = "ash")
        register("too long email", email = "a".repeat(250) + "@example.com")
        register("short password", password = "Pika123")
        register("password without uppercase", password = "pikachu-1234")
        register("password without lowercase", password = "PIKACHU-1234")
        register("too long password", password = "Ñ" + "ñ".repeat(36))
        record("missing fields", postJson("/api/auth/register", "{}").describe())
        verify("unknown registration", "not-a-token", "123456")
        resend("resend unknown registration", "not-a-token")

        assertTrue(mailbox.sent.isEmpty())
        assertMatchesSnapshot("auth-invalid-registration", transcript())
    }

    @Test
    fun `logins are refused for a while after five wrong passwords`() = withApi(clock, mailbox) {
        registerAndGetToken("ash")
        record("wrong password", postJson("/api/auth/login", login(password = "wrong")).describe())
        record("right password", postJson("/api/auth/login", login()).describe())
        repeat(MAX_FAILED_LOGINS) {
            record("wrong password ${it + 1}", postJson("/api/auth/login", login(username = "ASH", password = "x")).describe())
        }
        val limited = postJson("/api/auth/login", login())
        record("right password after five wrong", limited.describe())
        record("Retry-After", limited.headers[HttpHeaders.RetryAfter].toString())
        record("another user", postJson("/api/auth/login", login(username = "gary")).describe())
        record("too long password", postJson("/api/auth/login", login(username = "gary", password = "a".repeat(73))).describe())
        clock.advance(LOGIN_WINDOW)
        record("fifteen minutes later", postJson("/api/auth/login", login()).describe())

        assertMatchesSnapshot("auth-login-limit", transcript())
    }

    @Test
    fun `a session identifies its user until logout`() = withApi {
        val token = registerAndGetToken("ash")
        val otherDevice = valueOf("token", postJson("/api/auth/login", login()).bodyAsText())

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
    fun `neither the password, the email, the code nor the tokens reach the database`() =
        withApi(clock, mailbox) { dataSource ->
            val registrationToken = register("ash")
            val code = code("ash")

            val pending = dataSource.queryValue("SELECT pending_registrations::text FROM pending_registrations")
            listOf(TEST_PASSWORD, "ash@example.com", code, registrationToken).forEach { assertFalse(it in pending) }
            assertTrue(SessionToken.hash(registrationToken) in pending)
            assertTrue(testEmailHasher.hash("ash@example.com") in pending)
            val sends = dataSource.queryValue("SELECT string_agg(email_sends::text, ' ') FROM email_sends")
            assertFalse("ash@example.com" in sends)

            val token = valueOf("token", verifyResponse(registrationToken, code))
            val user = dataSource.queryValue("SELECT users::text FROM users")
            assertFalse(TEST_PASSWORD in user)
            assertFalse("ash@example.com" in user)
            assertTrue(user.contains("$2a$12$"))
            assertTrue(testEmailHasher.hash("ash@example.com") in user)

            val session = dataSource.queryValue("SELECT sessions::text FROM sessions")
            assertFalse(token in session)
            assertTrue(SessionToken.hash(token) in session)
            assertEquals("0", dataSource.queryValue("SELECT count(*) FROM pending_registrations"))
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

    @Test
    fun `codes are six random digits that only match their own hash`() {
        val codes = VerificationCodes("test-only-email-hash-key-0123456789")
        val generated = List(50) { codes.newCode() }

        assertTrue(generated.all { it.matches(Regex("\\d{6}")) })
        assertTrue(generated.toSet().size > 1)
        assertTrue(codes.matches("042917", codes.hash("042917")))
        assertFalse(codes.matches("042918", codes.hash("042917")))
        assertFalse(codes.matches("042917", null))
        assertFalse(codes.hash("042917") == VerificationCodes("another-email-hash-key-0123456789").hash("042917"))
    }

    // The username is "ash" unless the test says otherwise, so `name` labels the exchange
    private suspend fun ApplicationTestBuilder.register(
        name: String,
        username: String = name.takeIf { it.matches(Regex("[a-z]+")) } ?: "ash",
        email: String = "$username@example.com".lowercase(),
        password: String = TEST_PASSWORD,
        language: String? = null,
    ): String {
        val languageField = language?.let { ""","language":"$it"""" }.orEmpty()
        val response = postJson(
            "/api/auth/register",
            """{"username":"$username","email":"$email","password":"$password"$languageField}""",
        )
        val body = response.bodyAsText()
        record("register $name", response.describe())
        return Regex(""""registrationToken":"([^"]+)"""").find(body)?.groupValues?.get(1) ?: "none"
    }

    private suspend fun ApplicationTestBuilder.verify(name: String, registrationToken: String, code: String) {
        record(name, postJson("/api/auth/register/verify", verifyBody(registrationToken, code)).describe())
    }

    private suspend fun ApplicationTestBuilder.verifyResponse(registrationToken: String, code: String) =
        postJson("/api/auth/register/verify", verifyBody(registrationToken, code)).bodyAsText()

    private suspend fun ApplicationTestBuilder.resend(
        name: String,
        registrationToken: String,
        email: String = "ash@example.com",
        language: String? = null,
    ) {
        val languageField = language?.let { ""","language":"$it"""" }.orEmpty()
        val body = """{"registrationToken":"$registrationToken","email":"$email"$languageField}"""
        record(name, postJson("/api/auth/register/resend", body).describe())
    }

    private fun verifyBody(registrationToken: String, code: String) =
        """{"registrationToken":"$registrationToken","code":"$code"}"""

    private fun code(username: String) = mailbox.lastCode("$username@example.com")

    private fun wrongCode(code: String) = if (code == "000000") "111111" else "000000"

    private fun login(username: String = "ash", password: String = TEST_PASSWORD) =
        """{"username":"$username","password":"$password"}"""

    private fun record(name: String, result: String) {
        log += "$name -> $result"
    }

    private fun transcript() = log.joinToString("\n")

    /** Codes change on every run, so the snapshot shows where they go. */
    private fun Email.describe() =
        "to: $to\nsubject: $subject\n\n$text\n\n$html".replace(Regex("""\b\d{6}\b"""), "<code>")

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
