package dev.pokegame.email

/** An email ready to go. Not a data class, so that printing one never shows a code. */
class Email(val to: String, val subject: String, val text: String, val html: String)

/** Delivers emails. [send] returns once the provider accepted the email. */
fun interface EmailSender {
    /**
     * @throws EmailUnavailableException when no provider is configured
     * @throws EmailQuotaException when the provider's daily allowance is used up
     * @throws EmailFailedException when the provider could not be reached or refused the email
     */
    suspend fun send(email: Email)
}

sealed class EmailException(message: String, cause: Throwable? = null) : Exception(message, cause)

class EmailUnavailableException(message: String) : EmailException(message)

class EmailQuotaException(message: String) : EmailException(message)

class EmailFailedException(message: String, cause: Throwable? = null) : EmailException(message, cause)

/** Where emails come from: an address and, optionally, the name shown next to it. */
data class EmailAddress(val email: String, val name: String?) {
    companion object {
        private val withName = Regex("""^\s*(.*?)\s*<\s*([^<>\s]+)\s*>\s*$""")

        /** Reads `ash@example.com` or `PokeGame <ash@example.com>`. */
        fun parse(value: String): EmailAddress {
            val match = withName.matchEntire(value)
                ?: return EmailAddress(value.trim(), null)
            val (name, email) = match.destructured
            return EmailAddress(email, name.trim('"', ' ').ifEmpty { null })
        }
    }
}
