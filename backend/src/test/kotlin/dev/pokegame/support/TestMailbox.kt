package dev.pokegame.support

import dev.pokegame.email.Email
import dev.pokegame.email.EmailSender
import java.util.concurrent.CopyOnWriteArrayList

/** Keeps the emails the API sends instead of sending them, so tests can read the codes. */
class TestMailbox : EmailSender {
    val sent: MutableList<Email> = CopyOnWriteArrayList()

    /** Set to make the next emails fail. */
    var failure: Exception? = null

    override suspend fun send(email: Email) {
        failure?.let { throw it }
        sent += email
    }

    /** The six digits of the last code sent to [to]. */
    fun lastCode(to: String): String {
        val email = sent.last { it.to == to }
        return checkNotNull(codePattern.find(email.text)) { "No code in: ${email.subject}" }.value
    }

    private companion object {
        val codePattern = Regex("""\b\d{6}\b""")
    }
}
