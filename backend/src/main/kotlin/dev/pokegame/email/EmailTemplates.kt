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

/** Why a code or a notice is sent. Each one has its own hourly allowance per address (see [CodeMailer]). */
enum class CodePurpose(val id: String) {
    REGISTER("register"),
    RESET_PASSWORD("reset_password"),

    /** To the current address, to prove it is the owner who changes it */
    CHANGE_EMAIL("change_email"),

    /** To the new address, to prove it is theirs too */
    NEW_EMAIL("new_email"),
}

/** Sent instead of a code when the address cannot be used. */
private class Notice(val subject: String, val body: String, val ignore: String)

/** What an email says, apart from the code itself. */
private class Texts(
    val codeSubject: String,
    val codeIntro: String,
    val codeExpiry: String,
    val codeIgnore: String,
    val notice: Notice? = null,
)

private val registerTexts = mapOf(
    EmailLanguage.EN to Texts(
        codeSubject = "Your $APP_NAME code: %s",
        codeIntro = "This is your code to create your $APP_NAME account:",
        codeExpiry = "It expires in %d minutes.",
        codeIgnore = "If you did not ask for it, you can ignore this email.",
        notice = Notice(
            subject = "Someone tried to sign up to $APP_NAME with your email",
            body = "Someone tried to create a $APP_NAME account with this email, but it already has one. " +
                "If it was you, log in with your username instead.",
            ignore = "If it was not you, you can ignore this email: your account has not changed.",
        ),
    ),
    EmailLanguage.ES to Texts(
        codeSubject = "Tu código de $APP_NAME: %s",
        codeIntro = "Este es tu código para crear tu cuenta de $APP_NAME:",
        codeExpiry = "Caduca en %d minutos.",
        codeIgnore = "Si no lo has pedido, puedes ignorar este correo.",
        notice = Notice(
            subject = "Alguien ha intentado registrarse en $APP_NAME con tu correo",
            body = "Alguien ha intentado crear una cuenta de $APP_NAME con este correo, pero ya tiene una. " +
                "Si has sido tú, inicia sesión con tu nombre de usuario.",
            ignore = "Si no has sido tú, puedes ignorar este correo: tu cuenta no ha cambiado.",
        ),
    ),
)

// Nothing is sent when nobody has the address, so recovering has no notice
private val resetPasswordTexts = mapOf(
    EmailLanguage.EN to Texts(
        codeSubject = "Your $APP_NAME password reset code: %s",
        codeIntro = "This is your code to choose a new password for your $APP_NAME account:",
        codeExpiry = "It expires in %d minutes.",
        codeIgnore = "If you did not ask for it, you can ignore this email: your password has not changed.",
    ),
    EmailLanguage.ES to Texts(
        codeSubject = "Tu código para recuperar la contraseña de $APP_NAME: %s",
        codeIntro = "Este es tu código para elegir una contraseña nueva para tu cuenta de $APP_NAME:",
        codeExpiry = "Caduca en %d minutos.",
        codeIgnore = "Si no lo has pedido, puedes ignorar este correo: tu contraseña no ha cambiado.",
    ),
)

private val changeEmailTexts = mapOf(
    EmailLanguage.EN to Texts(
        codeSubject = "Your code to change your $APP_NAME email: %s",
        codeIntro = "This is your code to confirm that you want to change the email of your $APP_NAME account:",
        codeExpiry = "It expires in %d minutes.",
        codeIgnore = "If you did not ask for it, someone knows your password: change it as soon as you can.",
    ),
    EmailLanguage.ES to Texts(
        codeSubject = "Tu código para cambiar el correo de $APP_NAME: %s",
        codeIntro = "Este es tu código para confirmar que quieres cambiar el correo de tu cuenta de $APP_NAME:",
        codeExpiry = "Caduca en %d minutos.",
        codeIgnore = "Si no lo has pedido, alguien conoce tu contraseña: cámbiala cuanto antes.",
    ),
)

private val newEmailTexts = mapOf(
    EmailLanguage.EN to Texts(
        codeSubject = "Confirm your new $APP_NAME email: %s",
        codeIntro = "This is your code to use this email in your $APP_NAME account:",
        codeExpiry = "It expires in %d minutes.",
        codeIgnore = "If you did not ask for it, you can ignore this email.",
        notice = Notice(
            subject = "Someone tried to use your email in $APP_NAME",
            body = "Someone tried to move another $APP_NAME account to this email, but it already has one.",
            ignore = "You do not need to do anything: your account has not changed.",
        ),
    ),
    EmailLanguage.ES to Texts(
        codeSubject = "Confirma tu correo nuevo de $APP_NAME: %s",
        codeIntro = "Este es tu código para usar este correo en tu cuenta de $APP_NAME:",
        codeExpiry = "Caduca en %d minutos.",
        codeIgnore = "Si no lo has pedido, puedes ignorar este correo.",
        notice = Notice(
            subject = "Alguien ha intentado usar tu correo en $APP_NAME",
            body = "Alguien ha intentado pasar otra cuenta de $APP_NAME a este correo, pero ya tiene una.",
            ignore = "No tienes que hacer nada: tu cuenta no ha cambiado.",
        ),
    ),
)

private val textsByPurpose = mapOf(
    CodePurpose.REGISTER to registerTexts,
    CodePurpose.RESET_PASSWORD to resetPasswordTexts,
    CodePurpose.CHANGE_EMAIL to changeEmailTexts,
    CodePurpose.NEW_EMAIL to newEmailTexts,
)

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
        val notice = checkNotNull(texts(purpose, language).notice) { "No notice for ${purpose.id}" }
        return Email(
            to = to,
            subject = notice.subject,
            text = "${notice.body}\n\n${notice.ignore}",
            html = page(language, "<p>${notice.body}</p><p style=\"color:#555\">${notice.ignore}</p>"),
        )
    }

    private fun texts(purpose: CodePurpose, language: EmailLanguage): Texts =
        textsByPurpose.getValue(purpose).getValue(language)

    private fun page(language: EmailLanguage, body: String) =
        "<!DOCTYPE html><html lang=\"${language.code}\"><body style=\"font-family:sans-serif;color:#222\">" +
            "<h1 style=\"color:#dc0a2d;font-size:22px\">$APP_NAME</h1>$body</body></html>"
}
