package dev.pokegame.auth

import dev.pokegame.ErrorResponse
import dev.pokegame.email.CODE_LIFETIME
import dev.pokegame.email.CodeMailer
import dev.pokegame.email.CodePurpose
import dev.pokegame.email.EmailException
import dev.pokegame.email.EmailLanguage
import dev.pokegame.email.EmailQuotaException
import dev.pokegame.email.EmailUnavailableException
import dev.pokegame.email.RESEND_INTERVAL
import dev.pokegame.email.TooManyEmailsException
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.SessionToken
import dev.pokegame.sessions.requireUserId
import dev.pokegame.sessions.sessionToken
import dev.pokegame.users.UserRepository
import dev.pokegame.users.UserResponse
import dev.pokegame.users.toResponse
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.time.Clock

// Not data classes, so that printing a request never shows the password, the email or the code
@Serializable
class RegisterRequest(
    val username: String,
    val email: String,
    val password: String,
    /** The language of the app, for the email. English when missing or unknown */
    val language: String? = null,
)

@Serializable
class VerifyRequest(val registrationToken: String, val code: String)

/** The email again, since only its hash was kept. */
@Serializable
class ResendRequest(val registrationToken: String, val email: String, val language: String? = null)

@Serializable
class LoginRequest(val username: String, val password: String)

/** The token goes in `Authorization: Bearer <token>` on every later request. */
@Serializable
class SessionResponse(val token: String, val user: UserResponse)

/**
 * A registration waiting for its code. The same answer comes whether the email already has an
 * account or not, so nobody can find out which emails are registered.
 */
@Serializable
class PendingResponse(val registrationToken: String, val resendAfterSeconds: Long, val expiresInSeconds: Long)

/** Wrong codes allowed before a new one has to be asked for. */
const val MAX_CODE_ATTEMPTS = 5

private const val MAX_EMAIL_LENGTH = 254
private val usernamePattern = Regex("[A-Za-z0-9_]{3,30}")
private val emailPattern = Regex("""[^@\s]+@[^@\s]+\.[^@\s]+""")

/** What registering needs besides users and sessions. */
class Registration(
    val pending: PendingRegistrationRepository,
    val codes: VerificationCodes,
    val mailer: CodeMailer,
    val logins: LoginLimiter,
    val clock: Clock,
)

fun Route.authRoutes(users: UserRepository, emails: EmailHasher, sessions: SessionRepository, registration: Registration) {
    val pending = registration.pending
    val codes = registration.codes
    val mailer = registration.mailer
    val logins = registration.logins
    val clock = registration.clock

    route("/api/auth") {
        // Sends the code; the account is created once it is verified
        post("/register") {
            val request = call.receive<RegisterRequest>()
            val error = validate(request)
            if (error != null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
                return@post
            }

            val now = clock.instant()
            val email = request.email.trim()
            val emailHash = emails.hash(email)
            pending.deleteExpired(now)
            if (users.findByUsername(request.username) != null || pending.isReserved(request.username, emailHash, now)) {
                call.respond(HttpStatusCode.Conflict, ErrorResponse("username already in use"))
                return@post
            }

            val code = if (users.emailInUse(emailHash)) null else codes.newCode()
            val language = EmailLanguage.of(request.language)
            val passwordHash = withContext(Dispatchers.Default) { PasswordHasher.hash(request.password) }
            if (!call.sendCode(mailer, email, emailHash, language, code)) return@post

            val token = SessionToken.generate()
            pending.replace(
                tokenHash = SessionToken.hash(token),
                username = request.username,
                emailHash = emailHash,
                passwordHash = passwordHash,
                language = language.code,
                codeHash = code?.let(codes::hash),
                expiresAt = now.plus(CODE_LIFETIME),
            )
            call.respond(HttpStatusCode.Accepted, pendingResponse(token))
        }

        // The right code creates the account and logs it in
        post("/register/verify") {
            val request = call.receive<VerifyRequest>()
            val registering = pending.find(SessionToken.hash(request.registrationToken), clock.instant())
            when {
                registering == null ->
                    call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))

                registering.attempts >= MAX_CODE_ATTEMPTS ->
                    call.respond(HttpStatusCode.TooManyRequests, ErrorResponse("too many attempts, ask for a new code"))

                !codes.matches(request.code, registering.codeHash) -> {
                    pending.countAttempt(registering.id)
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("code is not valid"))
                }

                else -> {
                    val user = users.create(registering.username, registering.emailHash, registering.passwordHash)
                    pending.delete(registering.id)
                    if (user == null) {
                        // Someone else verified the same username or email first
                        call.respond(HttpStatusCode.Conflict, ErrorResponse("username or email already in use"))
                    } else {
                        call.respond(HttpStatusCode.Created, SessionResponse(sessions.create(user.id), user.toResponse()))
                    }
                }
            }
        }

        // A new code that replaces the previous one
        post("/register/resend") {
            val request = call.receive<ResendRequest>()
            val tokenHash = SessionToken.hash(request.registrationToken)
            val registering = pending.find(tokenHash, clock.instant())
            if (registering == null) {
                call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
                return@post
            }
            val email = request.email.trim()
            if (emails.hash(email) != registering.emailHash) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("email does not match the registration"))
                return@post
            }

            val code = if (users.emailInUse(registering.emailHash)) null else codes.newCode()
            val language = EmailLanguage.of(request.language ?: registering.language)
            if (!call.sendCode(mailer, email, registering.emailHash, language, code)) return@post

            pending.renewCode(registering.id, code?.let(codes::hash), clock.instant().plus(CODE_LIFETIME))
            call.respond(HttpStatusCode.Accepted, pendingResponse(request.registrationToken))
        }

        post("/login") {
            val request = call.receive<LoginRequest>()
            val retryAfter = logins.retryAfterSeconds(request.username)
            if (retryAfter != null) {
                call.respondLimit("too many login attempts, try again later", retryAfter)
                return@post
            }

            val user = users.findByUsername(request.username)
            val matches = withContext(Dispatchers.Default) {
                PasswordHasher.matches(request.password, user?.passwordHash)
            }
            if (user == null || !matches) {
                logins.failed(request.username)
                call.respond(HttpStatusCode.Unauthorized, ErrorResponse("invalid username or password"))
                return@post
            }

            logins.succeeded(request.username)
            call.respond(SessionResponse(sessions.create(user.id), user.toResponse()))
        }

        // Ends the session of the token sent; other devices stay logged in
        post("/logout") {
            call.sessionToken()?.let { sessions.delete(it) }
            call.respond(HttpStatusCode.NoContent)
        }

        get("/me") {
            val userId = call.requireUserId(sessions) ?: return@get
            val user = checkNotNull(users.findById(userId)) { "A session outlived its user" }
            call.respond(user.toResponse())
        }
    }
}


private fun pendingResponse(token: String) =
    PendingResponse(token, RESEND_INTERVAL.seconds, CODE_LIFETIME.seconds)

/** Sends the code, or the notice when [code] is null. Answers the error itself and returns false. */
internal suspend fun ApplicationCall.sendCode(
    mailer: CodeMailer,
    email: String,
    emailHash: String,
    language: EmailLanguage,
    code: String?,
    purpose: CodePurpose = CodePurpose.REGISTER,
): Boolean {
    try {
        mailer.send(email, emailHash, purpose, language, code)
        return true
    } catch (limit: TooManyEmailsException) {
        respondLimit(limit)
    } catch (failure: EmailException) {
        // The message names the cause, never the address nor the code
        application.log.error("The {} email could not be sent: {}", purpose.id, failure.message)
        val message = when (failure) {
            is EmailQuotaException -> "daily email limit reached, try again tomorrow"
            is EmailUnavailableException -> "email is not available, try again later"
            else -> "email could not be sent, try again later"
        }
        respond(HttpStatusCode.ServiceUnavailable, ErrorResponse(message))
    }
    return false
}

internal suspend fun ApplicationCall.respondLimit(limit: TooManyEmailsException) {
    val message = if (limit.tooSoon) "wait before asking for another code" else "too many codes asked for, try again later"
    respondLimit(message, limit.retryAfterSeconds)
}

internal suspend fun ApplicationCall.respondLimit(message: String, retryAfterSeconds: Long) {
    response.header(HttpHeaders.RetryAfter, retryAfterSeconds.toString())
    respond(HttpStatusCode.TooManyRequests, LimitResponse(message, retryAfterSeconds))
}

private fun validate(request: RegisterRequest): String? {
    val email = request.email.trim()
    return when {
        !usernamePattern.matches(request.username) ->
            "username must have 3 to 30 letters, digits or underscores"

        !isValidEmail(email) -> "email is not valid"

        else -> passwordError(request.password)
    }
}

/** Whether [email], already trimmed, looks like an address. */
internal fun isValidEmail(email: String) = email.length <= MAX_EMAIL_LENGTH && emailPattern.matches(email)

/** An error from a limit, with the seconds to wait before trying again. */
@Serializable
class LimitResponse(val error: String, val retryAfterSeconds: Long)
