package dev.pokegame.auth

import dev.pokegame.email.Email
import dev.pokegame.email.EmailFailedException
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
import io.ktor.client.statement.bodyAsText
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AccountRoutesTest {
    private val clock = TestClock()
    private val mailbox = TestMailbox()
    private val log = mutableListOf<String>()

    @Test
    fun `a forgotten password is reset with the emailed code`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        repeat(MAX_FAILED_LOGINS) { postJson("/api/auth/login", login(password = "Wrong-pass1")) }
        record("login while limited", postJson("/api/auth/login", login()).describe())

        val token = forgot("forgot", "ash@example.com")
        reset("new password before the code", token)
        verify("wrong code", token, wrongCode(code("ash")))
        verify("right code", token, code("ash"))
        verify("same code again", token, code("ash"))
        resend("resend once verified", token, "ash@example.com")
        reset("weak password", token, password = "pikachu")
        reset("new password", token)
        reset("new password again", token)

        record("old session", me(session))
        record("old password", postJson("/api/auth/login", login()).describe())
        record("new password", postJson("/api/auth/login", login(password = NEW_PASSWORD)).describe())

        assertEquals("""
            login while limited -> 429 {"error":"too many login attempts, try again later","retryAfterSeconds":900}
            forgot -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            new password before the code -> 409 {"error":"complete the previous step first"}
            wrong code -> 400 {"error":"code is not valid"}
            right code -> 204
            same code again -> 409 {"error":"complete the previous step first"}
            resend once verified -> 409 {"error":"complete the previous step first"}
            weak password -> 400 {"error":"password must have at least 8 characters"}
            new password -> 204
            new password again -> 410 {"error":"code has expired"}
            old session -> 401 {"error":"login required"}
            old password -> 401 {"error":"invalid username or password"}
            new password -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
    }

    @Test
    fun `an email without an account gets the same answers and no email`() = withApi(clock, mailbox) {
        registerAndGetToken("ash")
        mailbox.sent.clear()
        clock.advance(Duration.ofMinutes(1))

        val answers = listOf("ash@example.com", "nobody@example.com").map { email ->
            log.clear()
            val token = forgot("forgot", email)
            record("resend at once", resend(token, email))
            repeat(MAX_CODE_ATTEMPTS) { verify("wrong code ${it + 1}", token, wrongCode(lastCodeOr(email))) }
            verify("after five codes", token, "123456")
            clock.advance(Duration.ofSeconds(60))
            record("resend after a minute", resend(token, email))
            repeat(3) {
                clock.advance(Duration.ofSeconds(60))
                resend(token, email)
            }
            clock.advance(Duration.ofSeconds(60))
            record("sixth email in an hour", resend(token, email))
            reset("new password without the code", token)
            transcript()
        }
        log.clear()
        forgot("invalid email", "nobody")

        assertEquals(answers[0], answers[1])
        assertEquals(listOf("ash@example.com"), mailbox.sent.map { it.to }.distinct())
        assertEquals("""
            forgot -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend at once -> 429 {"error":"wait before asking for another code","retryAfterSeconds":60}
            wrong code 1 -> 400 {"error":"code is not valid"}
            wrong code 2 -> 400 {"error":"code is not valid"}
            wrong code 3 -> 400 {"error":"code is not valid"}
            wrong code 4 -> 400 {"error":"code is not valid"}
            wrong code 5 -> 400 {"error":"code is not valid"}
            after five codes -> 429 {"error":"too many attempts, ask for a new code"}
            resend after a minute -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            sixth email in an hour -> 429 {"error":"too many codes asked for, try again later","retryAfterSeconds":3300}
            new password without the code -> 409 {"error":"complete the previous step first"}
            invalid email -> 400 {"error":"email is not valid"}
        """.trimIndent(), "${answers[1]}\n${transcript()}")
    }

    @Test
    fun `a failed email gets the same answer as an email without an account`() = withApi(clock, mailbox) {
        registerAndGetToken("ash")
        mailbox.failure = EmailFailedException("unreachable")
        clock.advance(Duration.ofMinutes(1))
        forgot("email cannot be sent", "ash@example.com")
        forgot("no account", "nobody@example.com")
        forgot("again at once", "ash@example.com")

        assertEquals("""
            email cannot be sent -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            no account -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            again at once -> 429 {"error":"wait before asking for another code","retryAfterSeconds":60}
        """.trimIndent(), transcript())
    }

    @Test
    fun `recovery codes expire, run out and are replaced`() = withApi(clock, mailbox) {
        registerAndGetToken("ash")
        clock.advance(Duration.ofMinutes(1))
        val expired = forgot("forgot", "ash@example.com")
        clock.advance(Duration.ofMinutes(10))
        verify("after ten minutes", expired, code("ash"))
        resend("resend after ten minutes", expired, "ash@example.com")

        val token = forgot("forgot again", "ash@example.com")
        verify("first token after asking again", expired, code("ash"))
        repeat(MAX_CODE_ATTEMPTS) { verify("wrong code ${it + 1}", token, wrongCode(code("ash"))) }
        verify("right code after five wrong ones", token, code("ash"))
        val oldCode = code("ash")
        clock.advance(Duration.ofSeconds(60))
        resend("resend with another email", token, "misty@example.com")
        resend("resend", token, "ash@example.com")
        verify("previous code", token, oldCode)
        verify("new code", token, code("ash"))
        clock.advance(Duration.ofMinutes(10))
        reset("new password ten minutes after the code", token)

        assertEquals("""
            forgot -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            after ten minutes -> 410 {"error":"code has expired"}
            resend after ten minutes -> 410 {"error":"code has expired"}
            forgot again -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            first token after asking again -> 410 {"error":"code has expired"}
            wrong code 1 -> 400 {"error":"code is not valid"}
            wrong code 2 -> 400 {"error":"code is not valid"}
            wrong code 3 -> 400 {"error":"code is not valid"}
            wrong code 4 -> 400 {"error":"code is not valid"}
            wrong code 5 -> 400 {"error":"code is not valid"}
            right code after five wrong ones -> 429 {"error":"too many attempts, ask for a new code"}
            resend with another email -> 400 {"error":"email does not match"}
            resend -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            previous code -> 400 {"error":"code is not valid"}
            new code -> 204
            new password ten minutes after the code -> 410 {"error":"code has expired"}
        """.trimIndent(), transcript())
    }

    @Test
    fun `the password changes with the current one and logs out the other devices`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        val otherDevice = valueOf("token", postJson("/api/auth/login", login()).bodyAsText())

        changePassword("without session", null)
        changePassword("wrong current password", session, current = "Wrong-pass1")
        changePassword("weak new password", session, new = "short")
        changePassword("right current password", session)
        record("this device", me(session))
        record("other device", me(otherDevice))
        record("old password", postJson("/api/auth/login", login()).describe())
        record("new password", postJson("/api/auth/login", login(password = NEW_PASSWORD)).describe())

        assertEquals("""
            without session -> 401 {"error":"login required"}
            wrong current password -> 403 {"error":"current password is not valid"}
            weak new password -> 400 {"error":"password must have at least 8 characters"}
            right current password -> 204
            this device -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            other device -> 401 {"error":"login required"}
            old password -> 401 {"error":"invalid username or password"}
            new password -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
        """.trimIndent(), transcript())
    }

    @Test
    fun `wrong current passwords are limited`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        repeat(MAX_FAILED_LOGINS) { changePassword("wrong current password ${it + 1}", session, current = "Wrong-pass1") }
        changePassword("right current password", session)
        changeEmail("change the email", session, "ash@example.com")
        record("login is not limited", postJson("/api/auth/login", login()).describe())
        clock.advance(LOGIN_WINDOW)
        changePassword("fifteen minutes later", session)

        assertEquals("""
            wrong current password 1 -> 403 {"error":"current password is not valid"}
            wrong current password 2 -> 403 {"error":"current password is not valid"}
            wrong current password 3 -> 403 {"error":"current password is not valid"}
            wrong current password 4 -> 403 {"error":"current password is not valid"}
            wrong current password 5 -> 403 {"error":"current password is not valid"}
            right current password -> 429 {"error":"too many wrong passwords, try again later","retryAfterSeconds":900}
            change the email -> 429 {"error":"too many wrong passwords, try again later","retryAfterSeconds":900}
            login is not limited -> 200 {"token":"<token>","user":{"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}}
            fifteen minutes later -> 204
        """.trimIndent(), transcript())
    }

    @Test
    fun `the email changes in three steps`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        val otherDevice = valueOf("token", postJson("/api/auth/login", login()).bodyAsText())
        registerAndGetToken("misty")
        clock.advance(Duration.ofMinutes(1))

        changeEmail("without session", null, "ash@example.com")
        changeEmail("wrong password", session, "ash@example.com", password = "Wrong-pass1")
        changeEmail("another account's email", session, "misty@example.com")
        changeEmail("invalid email", session, "ash")
        val token = changeEmail("right password and email", session, "ash@example.com")
        newEmail("new email before the code", session, token, "ash.new@example.com")
        emailStep("verify-new", "new email code before the current one", session, token, code("ash"))
        emailStep("verify-current", "wrong code", session, token, wrongCode(code("ash")))
        emailStep("verify-current", "right code", session, token, code("ash"))
        emailStep("verify-current", "same code again", session, token, code("ash"))
        record("resend while choosing", emailResend(session, token, "ash@example.com"))
        newEmail("same email", session, token, "ASH@example.com")
        newEmail("misty's email", session, token, "misty@example.com")
        emailStep("verify-new", "any code for misty's email", session, token, "123456")
        newEmail("another new email", session, token, "ash.new@example.com")
        emailStep("verify-new", "current email's code", session, token, code("ash"))
        record("me before the new code", me(session))
        emailStep("verify-new", "right code", session, token, code("ash.new"))
        emailStep("verify-new", "same code again", session, token, code("ash.new"))

        record("this device", me(session))
        record("other device", me(otherDevice))
        mailbox.sent.clear()
        clock.advance(Duration.ofMinutes(1))
        forgot("forgot with the old email", "ash@example.com")
        forgot("forgot with the new email", "ash.new@example.com")
        record("emails", mailbox.sent.joinToString { it.to })

        assertEquals("""
            without session -> 401 {"error":"login required"}
            wrong password -> 403 {"error":"current password is not valid"}
            another account's email -> 403 {"error":"email does not match the account"}
            invalid email -> 400 {"error":"email is not valid"}
            right password and email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            new email before the code -> 409 {"error":"complete the previous step first"}
            new email code before the current one -> 409 {"error":"complete the previous step first"}
            wrong code -> 400 {"error":"code is not valid"}
            right code -> 204
            same code again -> 409 {"error":"complete the previous step first"}
            resend while choosing -> 409 {"error":"complete the previous step first"}
            same email -> 400 {"error":"new email is the current one"}
            misty's email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            any code for misty's email -> 400 {"error":"code is not valid"}
            another new email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            current email's code -> 400 {"error":"code is not valid"}
            me before the new code -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            right code -> 204
            same code again -> 410 {"error":"code has expired"}
            this device -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
            other device -> 401 {"error":"login required"}
            forgot with the old email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            forgot with the new email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            emails -> ash.new@example.com
        """.trimIndent(), transcript())
    }

    @Test
    fun `an email taken before it is saved is refused`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        val token = changeEmail("change", session, "ash@example.com")
        emailStep("verify-current", "current code", session, token, code("ash"))
        newEmail("new email", session, token, "gary@example.com")
        val newCode = code("gary")
        registerAndGetToken("gary")
        emailStep("verify-new", "new code once gary has it", session, token, newCode)
        record("me", me(session))

        assertEquals("""
            change -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            current code -> 204
            new email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            new code once gary has it -> 409 {"error":"email already in use"}
            me -> 200 {"id":1,"username":"ash","createdAt":"<date>","trainerSprite":null,"cardStyle":null,"language":null,"theme":null,"soundStyle":null,"role":"USER","alwaysShiny":false,"showLastSeen":true}
        """.trimIndent(), transcript())
    }

    @Test
    fun `email change codes expire, run out and are resent`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        val misty = registerAndGetToken("misty")
        clock.advance(Duration.ofMinutes(1))
        val expired = changeEmail("change", session, "ash@example.com")
        clock.advance(Duration.ofMinutes(10))
        emailStep("verify-current", "after ten minutes", session, expired, code("ash"))

        val token = changeEmail("change again", session, "ash@example.com")
        emailStep("verify-current", "misty with ash's token", misty, token, code("ash"))
        emailStep("verify-current", "reset endpoint with this token", null, token, code("ash"), base = "/api/auth/password/verify")
        repeat(MAX_CODE_ATTEMPTS) {
            emailStep("verify-current", "wrong code ${it + 1}", session, token, wrongCode(code("ash")))
        }
        emailStep("verify-current", "right code after five wrong ones", session, token, code("ash"))
        record("resend at once", emailResend(session, token, "ash@example.com"))
        clock.advance(Duration.ofSeconds(60))
        record("resend with another email", emailResend(session, token, "misty@example.com"))
        record("resend", emailResend(session, token, "ash@example.com"))
        emailStep("verify-current", "new code", session, token, code("ash"))
        newEmail("new email", session, token, "ash.new@example.com")
        clock.advance(Duration.ofSeconds(60))
        val firstNewCode = code("ash.new")
        record("resend to the new email", emailResend(session, token, "ash.new@example.com"))
        emailStep("verify-new", "first new code", session, token, firstNewCode)
        emailStep("verify-new", "last new code", session, token, code("ash.new"))

        assertEquals("""
            change -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            after ten minutes -> 410 {"error":"code has expired"}
            change again -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            misty with ash's token -> 410 {"error":"code has expired"}
            reset endpoint with this token -> 410 {"error":"code has expired"}
            wrong code 1 -> 400 {"error":"code is not valid"}
            wrong code 2 -> 400 {"error":"code is not valid"}
            wrong code 3 -> 400 {"error":"code is not valid"}
            wrong code 4 -> 400 {"error":"code is not valid"}
            wrong code 5 -> 400 {"error":"code is not valid"}
            right code after five wrong ones -> 429 {"error":"too many attempts, ask for a new code"}
            resend at once -> 429 {"error":"wait before asking for another code","retryAfterSeconds":60}
            resend with another email -> 400 {"error":"email does not match"}
            resend -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            new code -> 204
            new email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            resend to the new email -> 202 {"operationToken":"<token>","resendAfterSeconds":60,"expiresInSeconds":600}
            first new code -> 400 {"error":"code is not valid"}
            last new code -> 204
        """.trimIndent(), transcript())
    }

    @Test
    fun `a registration token does not recover a password`() = withApi(clock, mailbox) {
        val registration = valueOf(
            "registrationToken",
            postJson(
                "/api/auth/register",
                """{"username":"ash","email":"ash@example.com","password":"$TEST_PASSWORD"}""",
            ).bodyAsText(),
        )
        verify("registration token", registration, code("ash"))
        reset("reset with the registration token", registration)

        assertEquals("""
            registration token -> 410 {"error":"code has expired"}
            reset with the registration token -> 410 {"error":"code has expired"}
        """.trimIndent(), transcript())
    }

    @Test
    fun `emails go in the language of the app`() = withApi(clock, mailbox) {
        val session = registerAndGetToken("ash")
        registerAndGetToken("misty")
        mailbox.sent.clear()
        clock.advance(Duration.ofMinutes(1))
        forgot("forgot in Spanish", "ash@example.com", language = "es")
        forgot("forgot in English", "misty@example.com")
        val token = changeEmail("change in Spanish", session, "ash@example.com", language = "es")
        emailStep("verify-current", "current code", session, token, code("ash"))
        newEmail("new email", session, token, "ash.new@example.com")
        newEmail("email in use", session, token, "misty@example.com", language = "en")

        assertEquals("""
            to: ash@example.com
            subject: Tu código para recuperar la contraseña de PokeGame: <code>

            Este es tu código para elegir una contraseña nueva para tu cuenta de PokeGame:

            <code>

            Caduca en 10 minutos.
            Si no lo has pedido, puedes ignorar este correo: tu contraseña no ha cambiado.

            <!DOCTYPE html><html lang="es"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Este es tu código para elegir una contraseña nueva para tu cuenta de PokeGame:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>Caduca en 10 minutos.</p><p style="color:#555">Si no lo has pedido, puedes ignorar este correo: tu contraseña no ha cambiado.</p></body></html>

            ---

            to: misty@example.com
            subject: Your PokeGame password reset code: <code>

            This is your code to choose a new password for your PokeGame account:

            <code>

            It expires in 10 minutes.
            If you did not ask for it, you can ignore this email: your password has not changed.

            <!DOCTYPE html><html lang="en"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>This is your code to choose a new password for your PokeGame account:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>It expires in 10 minutes.</p><p style="color:#555">If you did not ask for it, you can ignore this email: your password has not changed.</p></body></html>

            ---

            to: ash@example.com
            subject: Tu código para cambiar el correo de PokeGame: <code>

            Este es tu código para confirmar que quieres cambiar el correo de tu cuenta de PokeGame:

            <code>

            Caduca en 10 minutos.
            Si no lo has pedido, alguien conoce tu contraseña: cámbiala cuanto antes.

            <!DOCTYPE html><html lang="es"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Este es tu código para confirmar que quieres cambiar el correo de tu cuenta de PokeGame:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>Caduca en 10 minutos.</p><p style="color:#555">Si no lo has pedido, alguien conoce tu contraseña: cámbiala cuanto antes.</p></body></html>

            ---

            to: ash.new@example.com
            subject: Confirma tu correo nuevo de PokeGame: <code>

            Este es tu código para usar este correo en tu cuenta de PokeGame:

            <code>

            Caduca en 10 minutos.
            Si no lo has pedido, puedes ignorar este correo.

            <!DOCTYPE html><html lang="es"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Este es tu código para usar este correo en tu cuenta de PokeGame:</p><p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0"><code></p><p>Caduca en 10 minutos.</p><p style="color:#555">Si no lo has pedido, puedes ignorar este correo.</p></body></html>

            ---

            to: misty@example.com
            subject: Someone tried to use your email in PokeGame

            Someone tried to move another PokeGame account to this email, but it already has one.

            You do not need to do anything: your account has not changed.

            <!DOCTYPE html><html lang="en"><body style="font-family:sans-serif;color:#222"><h1 style="color:#dc0a2d;font-size:22px">PokeGame</h1><p>Someone tried to move another PokeGame account to this email, but it already has one.</p><p style="color:#555">You do not need to do anything: your account has not changed.</p></body></html>
        """.trimIndent(), mailbox.sent.joinToString("\n\n---\n\n") { it.describe() })
    }

    @Test
    fun `neither the email nor the code reach the database`() = withApi(clock, mailbox) { dataSource ->
        val session = registerAndGetToken("ash")
        clock.advance(Duration.ofMinutes(1))
        val resetToken = forgot("forgot", "ash@example.com")
        val token = changeEmail("change", session, "ash@example.com")

        val rows = dataSource.queryValue("SELECT string_agg(account_codes::text, ' ') FROM account_codes")
        listOf("ash@example.com", code("ash"), resetToken, token).forEach { assertFalse(it in rows) }
        assertTrue(SessionToken.hash(token) in rows)
        assertTrue(testEmailHasher.hash("ash@example.com") in rows)
    }

    private suspend fun ApplicationTestBuilder.forgot(name: String, email: String, language: String? = null): String {
        val languageField = language?.let { ""","language":"$it"""" }.orEmpty()
        val response = postJson("/api/auth/password/forgot", """{"email":"$email"$languageField}""")
        record(name, response.describe())
        return tokenOf(response.bodyAsText())
    }

    private suspend fun ApplicationTestBuilder.verify(name: String, token: String, code: String) {
        record(name, postJson("/api/auth/password/verify", codeBody(token, code)).describe())
    }

    private suspend fun ApplicationTestBuilder.reset(name: String, token: String, password: String = NEW_PASSWORD) {
        val body = """{"operationToken":"$token","password":"$password"}"""
        record(name, postJson("/api/auth/password/reset", body).describe())
    }

    private suspend fun ApplicationTestBuilder.resend(name: String, token: String, email: String) {
        record(name, resend(token, email))
    }

    private suspend fun ApplicationTestBuilder.resend(token: String, email: String) =
        postJson("/api/auth/password/resend", """{"operationToken":"$token","email":"$email"}""").describe()

    private suspend fun ApplicationTestBuilder.changePassword(
        name: String,
        session: String?,
        current: String = TEST_PASSWORD,
        new: String = NEW_PASSWORD,
    ) {
        val body = """{"currentPassword":"$current","newPassword":"$new"}"""
        record(name, postJson("/api/auth/password/change", body, session).describe())
    }

    private suspend fun ApplicationTestBuilder.changeEmail(
        name: String,
        session: String?,
        email: String,
        password: String = TEST_PASSWORD,
        language: String? = null,
    ): String {
        val languageField = language?.let { ""","language":"$it"""" }.orEmpty()
        val body = """{"password":"$password","email":"$email"$languageField}"""
        val response = postJson("/api/auth/email/change", body, session)
        record(name, response.describe())
        return tokenOf(response.bodyAsText())
    }

    private suspend fun ApplicationTestBuilder.newEmail(
        name: String,
        session: String,
        token: String,
        email: String,
        language: String? = null,
    ) {
        val languageField = language?.let { ""","language":"$it"""" }.orEmpty()
        val body = """{"operationToken":"$token","email":"$email"$languageField}"""
        record(name, postJson("/api/auth/email/new", body, session).describe())
    }

    private suspend fun ApplicationTestBuilder.emailStep(
        step: String,
        name: String,
        session: String?,
        token: String,
        code: String,
        base: String = "/api/auth/email/$step",
    ) {
        record(name, postJson(base, codeBody(token, code), session).describe())
    }

    private suspend fun ApplicationTestBuilder.emailResend(session: String, token: String, email: String) =
        postJson("/api/auth/email/resend", """{"operationToken":"$token","email":"$email"}""", session).describe()

    private suspend fun ApplicationTestBuilder.me(session: String) =
        client.get("/api/auth/me") { bearerAuth(session) }.describe()

    private fun tokenOf(body: String) =
        Regex(""""operationToken":"([^"]+)"""").find(body)?.groupValues?.get(1) ?: "none"

    private fun codeBody(token: String, code: String) = """{"operationToken":"$token","code":"$code"}"""

    private fun code(username: String) = mailbox.lastCode("$username@example.com")

    private fun lastCodeOr(email: String) =
        if (mailbox.sent.any { it.to == email }) mailbox.lastCode(email) else "000000"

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

    private fun DataSource.queryValue(sql: String): String = connection.use { connection ->
        connection.createStatement().use { statement ->
            val rows = statement.executeQuery(sql)
            check(rows.next())
            rows.getString(1)
        }
    }

    private companion object {
        const val NEW_PASSWORD = "Bulbasaur-5678"
    }
}
