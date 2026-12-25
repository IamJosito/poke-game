package dev.pokegame.auth

import dev.pokegame.email.Email
import dev.pokegame.email.EmailFailedException
import dev.pokegame.email.EmailQuotaException
import dev.pokegame.email.EmailUnavailableException
import dev.pokegame.sessions.SessionToken
import dev.pokegame.support.TEST_PASSWORD
import dev.pokegame.support.TestClock
import dev.pokegame.support.TestMailbox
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

        assertEquals("""
            register ash -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            wrong code -> 400 {"error":"code is not valid"}
            right code -> 201 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
            same code again -> 410 {"error":"code has expired"}
            login -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
            register same username -> 409 {"error":"username already in use"}
        """.trimIndent(), transcript())
    }

    @Test
    fun `a code expires after ten minutes and frees the username`() = withApi(clock, mailbox) {
        val token = register("ash")
        clock.advance(Duration.ofMinutes(10))

        verify("verify after ten minutes", token, code("ash"))
        resend("resend after ten minutes", token)
        register("same username, another email", email = "other@example.com")

        assertEquals("""
            register ash -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            verify after ten minutes -> 410 {"error":"code has expired"}
            resend after ten minutes -> 410 {"error":"code has expired"}
            register same username, another email -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
        """.trimIndent(), transcript())
    }

    @Test
    fun `five wrong codes use up the code until a new one is sent`() = withApi(clock, mailbox) {
        val token = register("ash")
        repeat(MAX_CODE_ATTEMPTS) { verify("wrong code ${it + 1}", token, wrongCode(code("ash"))) }
        verify("right code after five wrong ones", token, code("ash"))
        clock.advance(Duration.ofSeconds(60))
        resend("resend", token)
        verify("new code", token, code("ash"))

        assertEquals("""
            register ash -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            wrong code 1 -> 400 {"error":"code is not valid"}
            wrong code 2 -> 400 {"error":"code is not valid"}
            wrong code 3 -> 400 {"error":"code is not valid"}
            wrong code 4 -> 400 {"error":"code is not valid"}
            wrong code 5 -> 400 {"error":"code is not valid"}
            right code after five wrong ones -> 429 {"error":"too many attempts, ask for a new code"}
            resend -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            new code -> 201 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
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
        assertEquals("""
            register ash -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend at once -> 429 {"error":"wait before asking for another code","retryAfterSeconds":60}
            resend after 59 seconds -> 429 {"error":"wait before asking for another code","retryAfterSeconds":1}
            resend after a minute -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend with another email -> 400 {"error":"email does not match the registration"}
            first code -> 400 {"error":"code is not valid"}
            resend 3 -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend 4 -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend 5 -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            sixth email in an hour -> 429 {"error":"too many codes asked for, try again later","retryAfterSeconds":3300}
            last code -> 201 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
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

        assertEquals("""
            register misty -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            any code -> 400 {"error":"code is not valid"}
            resend -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            another code -> 400 {"error":"code is not valid"}
            another code -> 400 {"error":"code is not valid"}
            another code -> 400 {"error":"code is not valid"}
            another code -> 400 {"error":"code is not valid"}
            another code -> 400 {"error":"code is not valid"}
            after five codes -> 429 {"error":"too many attempts, ask for a new code"}
        """.trimIndent(), transcript())
    }

    @Test
    fun `a username stays reserved while its registration waits`() = withApi(clock, mailbox) {
        val first = register("brock")
        register("same username, another email", username = "BROCK", email = "other@example.com")
        clock.advance(Duration.ofMinutes(1))
        val second = register("same username and email again", username = "brock")
        verify("first registration", first, code("brock"))
        verify("second registration", second, code("brock"))

        assertEquals("""
            register brock -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            register same username, another email -> 409 {"error":"username already in use"}
            register same username and email again -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            first registration -> 410 {"error":"code has expired"}
            second registration -> 201 {"token":"<token>","user":{"id":1,"username":"brock","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
    }

    @Test
    fun `emails go in the language of the app`() = withApi(clock, mailbox) {
        val token = register("ash", language = "es")
        clock.advance(Duration.ofMinutes(1))
        resend("resend in English", token, language = "en")
        registerAndGetToken("misty")
        clock.advance(Duration.ofMinutes(1))
        register("registered email in Spanish", username = "gary", email = "misty@example.com", language = "es")

        assertEquals("""
            to: ash@example.com
            subject: Tu código de PokeGame: <code>

            Este es tu código para crear tu cuenta de PokeGame:

            <code>

            Caduca en 10 minutos.
            Si no lo has pedido, puedes ignorar este correo.

            <!DOCTYPE html><html lang="es"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Este es tu código para crear tu cuenta de PokeGame:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>Caduca en 10 minutos.</p><p style="color:#555">Si no lo has pedido, puedes ignorar este correo.</p></body></html>

            ---

            to: ash@example.com
            subject: Your PokeGame code: <code>

            This is your code to create your PokeGame account:

            <code>

            It expires in 10 minutes.
            If you did not ask for it, you can ignore this email.

            <!DOCTYPE html><html lang="en"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>This is your code to create your PokeGame account:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>It expires in 10 minutes.</p><p style="color:#555">If you did not ask for it, you can ignore this email.</p></body></html>

            ---

            to: misty@example.com
            subject: Your PokeGame code: <code>

            This is your code to create your PokeGame account:

            <code>

            It expires in 10 minutes.
            If you did not ask for it, you can ignore this email.

            <!DOCTYPE html><html lang="en"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>This is your code to create your PokeGame account:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>It expires in 10 minutes.</p><p style="color:#555">If you did not ask for it, you can ignore this email.</p></body></html>

            ---

            to: misty@example.com
            subject: Alguien ha intentado registrarse en PokeGame con tu correo

            Alguien ha intentado crear una cuenta de PokeGame con este correo, pero ya tiene una. Si has sido tú, inicia sesión con tu nombre de usuario.

            Si no has sido tú, puedes ignorar este correo: tu cuenta no ha cambiado.

            <!DOCTYPE html><html lang="es"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Alguien ha intentado crear una cuenta de PokeGame con este correo, pero ya tiene una. Si has sido tú, inicia sesión con tu nombre de usuario.</p><p style="color:#555">Si no has sido tú, puedes ignorar este correo: tu cuenta no ha cambiado.</p></body></html>
        """.trimIndent(), mailbox.sent.joinToString("\n\n---\n\n") { it.describe() })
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

        assertEquals("""
            register daily quota used up -> 503 {"error":"daily email limit reached, try again tomorrow"}
            register provider unreachable -> 503 {"error":"email could not be sent, try again later"}
            register no provider configured -> 503 {"error":"email is not available, try again later"}
            register sent at last -> 202 {"registrationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            verify -> 201 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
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
        assertEquals("""
            register short username -> 400 {"error":"username must have 3 to 30 letters, digits or underscores"}
            register username with symbols -> 400 {"error":"username must have 3 to 30 letters, digits or underscores"}
            register invalid email -> 400 {"error":"email is not valid"}
            register too long email -> 400 {"error":"email is not valid"}
            register short password -> 400 {"error":"password must have at least 8 characters"}
            register password without uppercase -> 400 {"error":"password must have an uppercase and a lowercase letter"}
            register password without lowercase -> 400 {"error":"password must have an uppercase and a lowercase letter"}
            register too long password -> 400 {"error":"password must not exceed 72 bytes"}
            missing fields -> 400 Failed to convert request body to class dev.pokegame.auth.RegisterRequest
            unknown registration -> 410 {"error":"code has expired"}
            resend unknown registration -> 410 {"error":"code has expired"}
        """.trimIndent(), transcript())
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

        assertEquals("""
            wrong password -> 401 {"error":"invalid username or password"}
            right password -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
            wrong password 1 -> 401 {"error":"invalid username or password"}
            wrong password 2 -> 401 {"error":"invalid username or password"}
            wrong password 3 -> 401 {"error":"invalid username or password"}
            wrong password 4 -> 401 {"error":"invalid username or password"}
            wrong password 5 -> 401 {"error":"invalid username or password"}
            right password after five wrong -> 429 {"error":"too many login attempts, try again later","retryAfterSeconds":900}
            Retry-After -> 900
            another user -> 401 {"error":"invalid username or password"}
            too long password -> 401 {"error":"invalid username or password"}
            fifteen minutes later -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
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

        assertEquals(
            """
                me -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
                me without token -> 401 {"error":"login required"}
                me with unknown token -> 401 {"error":"login required"}
                me with another scheme -> 401 {"error":"login required"}
                logout -> 204
                me after logout -> 401 {"error":"login required"}
                logout again -> 204
                logout without token -> 204
                me on another device -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            """.trimIndent(),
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

    /** Codes change on every run, so the expected text shows where they go. */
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
