package dev.pokegame.email

import dev.pokegame.database.InstantColumnType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Clock
import java.time.Duration
import java.time.Instant
import kotlin.math.max

/** Codes sent by email last this long. */
val CODE_LIFETIME: Duration = Duration.ofMinutes(10)

/** The least time between two emails to the same address for the same purpose. */
val RESEND_INTERVAL: Duration = Duration.ofSeconds(60)

/** How many emails an address gets per hour for each purpose. */
const val MAX_EMAILS_PER_HOUR = 5

private val HOUR: Duration = Duration.ofHours(1)

private object EmailSends : Table("email_sends") {
    val emailHash = varchar("email_hash", 64)
    val purpose = varchar("purpose", 32)
    val sentAt = registerColumn("sent_at", InstantColumnType())
}

/** An address asked for emails too often. [retryAfterSeconds] says when it may ask again. */
class TooManyEmailsException(val tooSoon: Boolean, val retryAfterSeconds: Long) :
    Exception(if (tooSoon) "Asked again too soon" else "Hourly limit reached")

/**
 * Sends the codes that prove someone owns an address, or a notice when the address cannot be used,
 * and keeps each address under [RESEND_INTERVAL] and [MAX_EMAILS_PER_HOUR]. Registering, recovering
 * the password and changing the email use it: each [CodePurpose] counts apart.
 * Only the address's hash is kept, never the address nor the code.
 */
class CodeMailer(
    private val database: Database,
    private val sender: EmailSender,
    private val clock: Clock = Clock.systemUTC(),
) {
    /**
     * Sends [code] to [to], or the purpose's notice when [code] is null. Nothing is recorded when
     * the email fails, so it does not count against the address.
     *
     * @throws TooManyEmailsException before sending, when the address must wait
     * @throws EmailException when the email could not be sent
     */
    suspend fun send(to: String, emailHash: String, purpose: CodePurpose, language: EmailLanguage, code: String?) {
        checkAllowed(emailHash, purpose)
        val email = if (code == null) {
            EmailTemplates.notice(to, purpose, language)
        } else {
            EmailTemplates.code(to, purpose, language, code, CODE_LIFETIME.toMinutes())
        }
        sender.send(email)
        record(emailHash, purpose)
    }

    /**
     * Counts an email to [emailHash] without sending anything, so an address with no account
     * meets the same limits, at the same moments, as one that has an account.
     *
     * @throws TooManyEmailsException when the address must wait
     */
    suspend fun countWithoutSending(emailHash: String, purpose: CodePurpose) {
        checkAllowed(emailHash, purpose)
        record(emailHash, purpose)
    }

    private suspend fun checkAllowed(emailHash: String, purpose: CodePurpose) {
        val now = clock.instant()
        val recent = query {
            EmailSends
                .select(EmailSends.sentAt)
                .where {
                    (EmailSends.emailHash eq emailHash) and
                        (EmailSends.purpose eq purpose.id) and
                        (EmailSends.sentAt greater now.minus(HOUR))
                }
                .map { it[EmailSends.sentAt] }
                .sorted()
        }
        val last = recent.lastOrNull() ?: return

        val nextAllowed = last.plus(RESEND_INTERVAL)
        if (nextAllowed > now) {
            throw TooManyEmailsException(tooSoon = true, retryAfterSeconds = secondsBetween(now, nextAllowed))
        }
        if (recent.size >= MAX_EMAILS_PER_HOUR) {
            val freedAt = recent[recent.size - MAX_EMAILS_PER_HOUR].plus(HOUR)
            throw TooManyEmailsException(tooSoon = false, retryAfterSeconds = secondsBetween(now, freedAt))
        }
    }

    private suspend fun record(emailHash: String, purpose: CodePurpose) {
        val now = clock.instant()
        query {
            // Housekeeping: older sends no longer limit anyone
            EmailSends.deleteWhere { sentAt lessEq now.minus(HOUR) }
            EmailSends.insert {
                it[EmailSends.emailHash] = emailHash
                it[EmailSends.purpose] = purpose.id
                it[sentAt] = now
            }
        }
    }

    private fun secondsBetween(from: Instant, to: Instant): Long =
        max(1, Duration.between(from, to).plusMillis(999).seconds)

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
