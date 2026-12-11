package dev.pokegame.email

import io.ktor.server.config.ApplicationConfig
import org.slf4j.Logger
import org.slf4j.LoggerFactory

private val log: Logger = LoggerFactory.getLogger("dev.pokegame.email")

/** The `email` section of application.yaml. */
data class EmailConfig(val brevoApiKey: String, val sender: String, val required: Boolean) {
    val configured: Boolean get() = brevoApiKey.isNotBlank() && sender.isNotBlank()

    companion object {
        fun from(config: ApplicationConfig) = EmailConfig(
            brevoApiKey = config.propertyOrNull("email.brevoApiKey")?.getString().orEmpty(),
            sender = config.propertyOrNull("email.sender")?.getString().orEmpty(),
            required = config.propertyOrNull("email.required")?.getString().toBoolean(),
        )
    }
}

/**
 * Brevo when both its key and the sender are set. Otherwise, in production ([EmailConfig.required])
 * every email fails with a clear error; anywhere else they are only written to the log.
 */
fun emailSenderFor(config: EmailConfig, brevoClient: () -> io.ktor.client.HttpClient = ::brevoHttpClient): EmailSender =
    when {
        config.configured -> BrevoEmailSender(config.brevoApiKey, EmailAddress.parse(config.sender), brevoClient())

        config.required -> {
            log.error("BREVO_API_KEY or EMAIL_SENDER is missing: no email can be sent, so nobody can register")
            UnavailableEmailSender
        }

        else -> {
            log.warn("BREVO_API_KEY or EMAIL_SENDER is missing: emails are written to the log instead of sent")
            LogEmailSender
        }
    }

/** For production without Brevo: refuses every email instead of pretending to send it. */
object UnavailableEmailSender : EmailSender {
    override suspend fun send(email: Email) {
        throw EmailUnavailableException("Email is not configured: set BREVO_API_KEY and EMAIL_SENDER")
    }
}

/**
 * Local development only, never in production: writes the email to the log, code included, so an
 * account can be created without internet or a Brevo key.
 */
object LogEmailSender : EmailSender {
    override suspend fun send(email: Email) {
        log.info("Email not sent (local development) to {}: {}\n{}", email.to, email.subject, email.text)
    }
}
