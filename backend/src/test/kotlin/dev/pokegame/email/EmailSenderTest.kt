package dev.pokegame.email

import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.http.HttpStatusCode
import io.ktor.serialization.kotlinx.json.json
import io.ktor.server.config.MapApplicationConfig
import io.ktor.server.request.header
import io.ktor.server.request.receiveText
import io.ktor.server.response.respondText
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.testing.testApplication
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertSame

class EmailSenderTest {
    private val email = Email("ash@example.com", "Your code", "Your code is <code>", "<p>Your code is <code></p>")

    @Test
    fun `Brevo receives the email through its HTTP API`() {
        val requests = mutableListOf<String>()
        val answers = ArrayDeque(
            listOf(
                HttpStatusCode.Created to """{"messageId":"<1@example.com>"}""",
                HttpStatusCode.PaymentRequired to """{"code":"not_enough_credits","message":"No credits"}""",
                HttpStatusCode.BadRequest to """{"code":"not_enough_credits","message":"Daily limit"}""",
                HttpStatusCode.TooManyRequests to """{"message":"Too many requests"}""",
                HttpStatusCode.Unauthorized to """{"code":"unauthorized","message":"Key not found"}""",
            ),
        )
        testApplication {
            routing {
                post("/v3/smtp/email") {
                    requests += "api-key: ${call.request.header("api-key")}\n${call.receiveText()}"
                    val (status, body) = answers.removeFirst()
                    call.respondText(body, status = status)
                }
            }
            val http = createClient { install(ContentNegotiation) { json(Json { explicitNulls = false }) } }
            val sender = BrevoEmailSender("test-key", EmailAddress.parse("PokeGame <no-reply@example.com>"), http, "")

            sender.send(email)
            val failures = List(4) { runCatching { sender.send(email) }.exceptionOrNull() }

            assertEquals(
                """
                    api-key: test-key
                    {"sender":{"email":"no-reply@example.com","name":"PokeGame"},"to":[{"email":"ash@example.com"}],"subject":"Your code","htmlContent":"<p>Your code is <code></p>","textContent":"Your code is <code>"}

                    EmailQuotaException: Brevo refused the email for lack of credits: 402 Payment Required {"code":"not_enough_credits","message":"No credits"}

                    EmailQuotaException: Brevo refused the email for lack of credits: 400 Bad Request {"code":"not_enough_credits","message":"Daily limit"}

                    EmailQuotaException: Brevo refused the email for lack of credits: 429 Too Many Requests {"message":"Too many requests"}

                    EmailFailedException: Brevo refused the email: 401 Unauthorized {"code":"unauthorized","message":"Key not found"}
                """.trimIndent(),
                (requests.take(1) + failures.map { "${it?.javaClass?.simpleName}: ${it?.message}" })
                    .joinToString("\n\n"),
            )
        }
    }

    @Test
    fun `a Brevo that cannot be reached fails the email`() {
        val client = brevoHttpClient()
        val sender = BrevoEmailSender("test-key", EmailAddress("no-reply@example.com", null), client, "http://127.0.0.1:1")

        assertFailsWith<EmailFailedException> { runBlocking { sender.send(email) } }
        client.close()
    }

    @Test
    fun `senders are read with or without a name`() {
        assertEquals(EmailAddress("no-reply@example.com", "PokeGame"), EmailAddress.parse("PokeGame <no-reply@example.com>"))
        assertEquals(EmailAddress("no-reply@example.com", "Poke Game"), EmailAddress.parse("\"Poke Game\" <no-reply@example.com>"))
        assertEquals(EmailAddress("no-reply@example.com", null), EmailAddress.parse(" <no-reply@example.com>"))
        assertEquals(EmailAddress("no-reply@example.com", null), EmailAddress.parse(" no-reply@example.com "))
    }

    @Test
    fun `Brevo is used only with a key and a sender, and production never fakes the emails`() {
        fun config(vararg values: Pair<String, String>) = EmailConfig.from(MapApplicationConfig(*values))

        val brevo = emailSenderFor(config("email.brevoApiKey" to "key", "email.sender" to "a@example.com"))
        assertIs<BrevoEmailSender>(brevo)
        assertSame(LogEmailSender, emailSenderFor(config()))
        assertSame(LogEmailSender, emailSenderFor(config("email.brevoApiKey" to "key", "email.required" to "false")))
        assertSame(UnavailableEmailSender, emailSenderFor(config("email.sender" to "a@example.com", "email.required" to "true")))

        runBlocking { LogEmailSender.send(email) }
        assertFailsWith<EmailUnavailableException> { runBlocking { UnavailableEmailSender.send(email) } }
    }

    @Test
    fun `unknown languages get English`() {
        assertEquals(EmailLanguage.ES, EmailLanguage.of("ES"))
        assertEquals(EmailLanguage.EN, EmailLanguage.of("fr"))
        assertEquals(EmailLanguage.EN, EmailLanguage.of(null))
    }
}
