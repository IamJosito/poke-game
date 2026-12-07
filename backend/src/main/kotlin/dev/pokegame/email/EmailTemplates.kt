package dev.pokegame.email

private const val APP_NAME = "PokeGame"

/** The languages of the app; anything else gets English. */
enum class EmailLanguage(val code: String) {
    EN("en"),
    ES("es"),
    ;

    companion object {
        fun of(code: String?): EmailLanguage = entries.firstOrNull { it.code == code?.lowercase() } ?: EN
    }
}

/**
 * Why a code or a notice is sent. Each one has its own hourly allowance per address (see
 * [CodeMailer]). Recovering the password and changing the email add their purposes here.
 */
enum class CodePurpose(val id: String) {
    REGISTER("register"),
}

/** What an email says, apart from the code itself. */
private class Texts(
    val codeSubject: String,
    val codeIntro: String,
    val codeExpiry: String,
    val codeIgnore: String,
    val noticeSubject: String,
    val noticeBody: String,
    val noticeIgnore: String,
)

private val registerTexts = mapOf(
    EmailLanguage.EN to Texts(
        codeSubject = "Your $APP_NAME code: %s",
        codeIntro = "This is your code to create your $APP_NAME account:",
        codeExpiry = "It expires in %d minutes.",
        codeIgnore = "If you did not ask for it, you can ignore this email.",
        noticeSubject = "Someone tried to sign up to $APP_NAME with your email",
        noticeBody = "Someone tried to create a $APP_NAME account with this email, but it already has one. " +
            "If it was you, log in with your username instead.",
        noticeIgnore = "If it was not you, you can ignore this email: your account has not changed.",
    ),
    EmailLanguage.ES to Texts(
        codeSubject = "Tu código de $APP_NAME: %s",
        codeIntro = "Este es tu código para crear tu cuenta de $APP_NAME:",
        codeExpiry = "Caduca en %d minutos.",
        codeIgnore = "Si no lo has pedido, puedes ignorar este correo.",
        noticeSubject = "Alguien ha intentado registrarse en $APP_NAME con tu correo",
        noticeBody = "Alguien ha intentado crear una cuenta de $APP_NAME con este correo, pero ya tiene una. " +
            "Si has sido tú, inicia sesión con tu nombre de usuario.",
        noticeIgnore = "Si no has sido tú, puedes ignorar este correo: tu cuenta no ha cambiado.",
    ),
)

private val textsByPurpose = mapOf(CodePurpose.REGISTER to registerTexts)

object EmailTemplates {
    /** The email that carries [code], valid for [minutes]. */
    fun code(to: String, purpose: CodePurpose, language: EmailLanguage, code: String, minutes: Long): Email {
        val texts = texts(purpose, language)
        val expiry = texts.codeExpiry.format(minutes)
        return Email(
            to = to,
            subject = texts.codeSubject.format(code),
            text = "${texts.codeIntro}\n\n$code\n\n$expiry\n${texts.codeIgnore}",
            html = page(
                language,
                "<p>${texts.codeIntro}</p>" +
                    "<p style=\"font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0\">$code</p>" +
                    "<p>$expiry</p><p style=\"color:#555\">${texts.codeIgnore}</p>",
            ),
        )
    }

    /** Sent instead of a code when the address cannot be used, so the screen answers the same. */
    fun notice(to: String, purpose: CodePurpose, language: EmailLanguage): Email {
        val texts = texts(purpose, language)
        return Email(
            to = to,
            subject = texts.noticeSubject,
            text = "${texts.noticeBody}\n\n${texts.noticeIgnore}",
            html = page(language, "<p>${texts.noticeBody}</p><p style=\"color:#555\">${texts.noticeIgnore}</p>"),
        )
    }

    private fun texts(purpose: CodePurpose, language: EmailLanguage): Texts =
        textsByPurpose.getValue(purpose).getValue(language)

    private fun page(language: EmailLanguage, body: String) =
        "<!DOCTYPE html><html lang=\"${language.code}\"><body style=\"font-family:sans-serif;color:#222\">" +
            "<h1 style=\"color:#dc0a2d;font-size:22px\">$APP_NAME</h1>$body</body></html>"
}
