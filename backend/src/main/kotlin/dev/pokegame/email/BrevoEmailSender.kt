package dev.pokegame.email

import io.ktor.client.HttpClient
import io.ktor.client.engine.java.Java
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.ContentNegotiation
import io.ktor.client.request.accept
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.isSuccess
import io.ktor.serialization.kotlinx.json.json
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

const val BREVO_URL = "https://api.brevo.com"

private const val TIMEOUT_MILLIS = 15_000L

@Serializable
private class BrevoContact(val email: String, val name: String? = null)

@Serializable
private class BrevoEmail(
    val sender: BrevoContact,
    val to: List<BrevoContact>,
    val subject: String,
    val htmlContent: String,
    val textContent: String,
)

/** The client [BrevoEmailSender] uses outside tests. */
fun brevoHttpClient(): HttpClient = HttpClient(Java) {
    install(ContentNegotiation) {
        json(Json { explicitNulls = false })
    }
    install(HttpTimeout) {
        requestTimeoutMillis = TIMEOUT_MILLIS
        connectTimeoutMillis = TIMEOUT_MILLIS
    }
}

/**
 * Sends through Brevo's HTTP API (https://developers.brevo.com/reference/sendtransacemail), since
 * Render's free plan blocks the SMTP ports. Brevo receives the address in order to deliver the
 * email; it is still not stored here.
 */
class BrevoEmailSender(
    private val apiKey: String,
    private val sender: EmailAddress,
    private val client: HttpClient,
    private val baseUrl: String = BREVO_URL,
) : EmailSender {
    override suspend fun send(email: Email) {
        val response = try {
            client.post("$baseUrl/v3/smtp/email") {
                header("api-key", apiKey)
                contentType(ContentType.Application.Json)
                accept(ContentType.Application.Json)
                setBody(
                    BrevoEmail(
                        sender = BrevoContact(sender.email, sender.name),
                        to = listOf(BrevoContact(email.to)),
                        subject = email.subject,
                        htmlContent = email.html,
                        textContent = email.text,
                    ),
                )
            }
        } catch (cancellation: CancellationException) {
            throw cancellation
        } catch (failure: Exception) {
            throw EmailFailedException("Brevo could not be reached: $failure", failure)
        }

        if (response.status.isSuccess()) return

        // Brevo's error bodies say what went wrong, never what the email said
        val body = runCatching { response.bodyAsText() }.getOrDefault("").take(300)
        if (response.status in quotaStatuses || "not_enough_credits" in body) {
            throw EmailQuotaException("Brevo refused the email for lack of credits: ${response.status} $body")
        }
        throw EmailFailedException("Brevo refused the email: ${response.status} $body")
    }

    private companion object {
        val quotaStatuses = setOf(HttpStatusCode.PaymentRequired, HttpStatusCode.TooManyRequests)
    }
}
