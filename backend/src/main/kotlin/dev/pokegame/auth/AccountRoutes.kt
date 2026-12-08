package dev.pokegame.auth

import dev.pokegame.ErrorResponse
import dev.pokegame.email.CODE_LIFETIME
import dev.pokegame.email.CodePurpose
import dev.pokegame.email.EmailException
import dev.pokegame.email.EmailLanguage
import dev.pokegame.email.RESEND_INTERVAL
import dev.pokegame.email.TooManyEmailsException
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.SessionToken
import dev.pokegame.sessions.requireUserId
import dev.pokegame.sessions.sessionToken
import dev.pokegame.users.UserRepository
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.log
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

// Not data classes, so that printing a request never shows a password, an email or a code
@Serializable
class ForgotPasswordRequest(val email: String, val language: String? = null)

/** The email again, since only its hash was kept. */
@Serializable
class ResendCodeRequest(val operationToken: String, val email: String, val language: String? = null)

@Serializable
class CodeRequest(val operationToken: String, val code: String)

@Serializable
class ResetPasswordRequest(val operationToken: String, val password: String)

@Serializable
class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

/** [email] is the current one, which must match the account's. */
@Serializable
class ChangeEmailRequest(val password: String, val email: String, val language: String? = null)

@Serializable
class NewEmailRequest(val operationToken: String, val email: String, val language: String? = null)

/**
 * An operation waiting for a code. Recovering the password answers the same whether the email has
 * an account or not, so nobody can find out which emails are registered.
 */
@Serializable
class OperationResponse(val operationToken: String, val resendAfterSeconds: Long, val expiresInSeconds: Long)

private const val WRONG_STEP = "complete the previous step first"
private const val WRONG_PASSWORD = "current password is not valid"

/**
 * Recovering the password with an emailed code, and changing the password or the email while
 * logged in. Every code follows the rules of registering: see [Registration].
 * [passwordChecks] limits the wrong current passwords of each user, as [LoginLimiter] does with logins.
 */
fun Route.accountRoutes(
    users: UserRepository,
    emails: EmailHasher,
    sessions: SessionRepository,
    registration: Registration,
    operations: AccountCodeRepository,
    passwordChecks: LoginLimiter,
) {
    val codes = registration.codes
    val mailer = registration.mailer
    val clock = registration.clock

    /** Answers the error itself and returns false unless [code] is the one awaited at [step]. */
    suspend fun ApplicationCall.checkCode(operation: AccountCode?, step: AccountStep, code: String): Boolean {
        when {
            operation == null -> respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
            operation.step != step -> respond(HttpStatusCode.Conflict, ErrorResponse(WRONG_STEP))
            operation.attempts >= MAX_CODE_ATTEMPTS ->
                respond(HttpStatusCode.TooManyRequests, ErrorResponse("too many attempts, ask for a new code"))

            !codes.matches(code, operation.codeHash) -> {
                operations.countAttempt(operation.id)
                respond(HttpStatusCode.BadRequest, ErrorResponse("code is not valid"))
            }

            else -> return true
        }
        return false
    }

    /**
     * Sends a recovery code to an account's email, or only counts it when there is no account, so
     * both meet the same limits and get the same answer. A failed email is logged and otherwise
     * answered as if sent: an error would tell that the account exists.
     */
    suspend fun ApplicationCall.sendRecovery(email: String, emailHash: String, language: EmailLanguage, code: String?): Boolean {
        val purpose = CodePurpose.RESET_PASSWORD
        try {
            if (code == null) mailer.countWithoutSending(emailHash, purpose) else mailer.send(email, emailHash, purpose, language, code)
        } catch (limit: TooManyEmailsException) {
            respondLimit(limit)
            return false
        } catch (failure: EmailException) {
            application.log.error("The {} email could not be sent: {}", purpose.id, failure.message)
            mailer.countWithoutSending(emailHash, purpose)
        }
        return true
    }

    /** The unexpired email change of [token], only for the user who started it. */
    suspend fun findEmailChange(token: String, userId: Long): AccountCode? =
        operations.find(SessionToken.hash(token), AccountOperation.CHANGE_EMAIL, clock.instant())
            ?.takeIf { it.userId == userId }

    /** Whether [password] is the user's, counting the wrong ones. Answers the error itself. */
    suspend fun ApplicationCall.checkCurrentPassword(userId: Long, password: String): Boolean {
        val key = userId.toString()
        val retryAfter = passwordChecks.retryAfterSeconds(key)
        if (retryAfter != null) {
            respondLimit("too many wrong passwords, try again later", retryAfter)
            return false
        }
        val user = checkNotNull(users.findById(userId)) { "A session outlived its user" }
        val matches = withContext(Dispatchers.Default) { PasswordHasher.matches(password, user.passwordHash) }
        if (!matches) {
            passwordChecks.failed(key)
            // Not 401, which would tell the web that the session is gone
            respond(HttpStatusCode.Forbidden, ErrorResponse(WRONG_PASSWORD))
        }
        return matches
    }

    route("/api/auth/password") {
        // Same answer, limits included, whether the email has an account or not
        post("/forgot") {
            val request = call.receive<ForgotPasswordRequest>()
            val email = request.email.trim()
            if (!isValidEmail(email)) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("email is not valid"))
                return@post
            }
            val emailHash = emails.hash(email)
            val user = users.findByEmailHash(emailHash)
            val code = user?.let { codes.newCode() }
            val language = EmailLanguage.of(request.language ?: user?.language)
            if (!call.sendRecovery(email, emailHash, language, code)) return@post

            val token = SessionToken.generate()
            val now = clock.instant()
            operations.start(
                tokenHash = SessionToken.hash(token),
                operation = AccountOperation.RESET_PASSWORD,
                userId = user?.id,
                step = AccountStep.CODE,
                emailHash = emailHash,
                language = language.code,
                codeHash = code?.let(codes::hash),
                expiresAt = now.plus(CODE_LIFETIME),
                now = now,
            )
            call.respond(HttpStatusCode.Accepted, operationResponse(token))
        }

        post("/resend") {
            val request = call.receive<ResendCodeRequest>()
            val operation = operations.find(
                SessionToken.hash(request.operationToken),
                AccountOperation.RESET_PASSWORD,
                clock.instant(),
            )
            val email = request.email.trim()
            when {
                operation == null -> call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
                operation.step != AccountStep.CODE -> call.respond(HttpStatusCode.Conflict, ErrorResponse(WRONG_STEP))
                emails.hash(email) != operation.emailHash ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("email does not match"))

                else -> {
                    val code = operation.userId?.let { codes.newCode() }
                    val language = EmailLanguage.of(request.language ?: operation.language)
                    if (!call.sendRecovery(email, operation.emailHash, language, code)) return@post
                    operations.moveTo(operation.id, AccountStep.CODE, code?.let(codes::hash), clock.instant().plus(CODE_LIFETIME))
                    call.respond(HttpStatusCode.Accepted, operationResponse(request.operationToken))
                }
            }
        }

        // The right code lets the new password be chosen
        post("/verify") {
            val request = call.receive<CodeRequest>()
            val operation = operations.find(
                SessionToken.hash(request.operationToken),
                AccountOperation.RESET_PASSWORD,
                clock.instant(),
            )
            if (!call.checkCode(operation, AccountStep.CODE, request.code)) return@post
            operations.moveTo(checkNotNull(operation).id, AccountStep.VERIFIED, null, clock.instant().plus(CODE_LIFETIME))
            call.respond(HttpStatusCode.NoContent)
        }

        // Logs out everywhere and lifts the login limit, so the new password works at once
        post("/reset") {
            val request = call.receive<ResetPasswordRequest>()
            val operation = operations.find(
                SessionToken.hash(request.operationToken),
                AccountOperation.RESET_PASSWORD,
                clock.instant(),
            )
            val error = passwordError(request.password)
            when {
                operation == null -> call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
                operation.step != AccountStep.VERIFIED || operation.userId == null ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse(WRONG_STEP))

                error != null -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
                else -> {
                    val user = checkNotNull(users.findById(operation.userId))
                    val passwordHash = withContext(Dispatchers.Default) { PasswordHasher.hash(request.password) }
                    users.updatePassword(user.id, passwordHash)
                    operations.delete(operation.id)
                    sessions.deleteAll(user.id)
                    registration.logins.succeeded(user.username)
                    passwordChecks.succeeded(user.id.toString())
                    call.respond(HttpStatusCode.NoContent)
                }
            }
        }

        // Logs out the other devices; this one stays logged in
        post("/change") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ChangePasswordRequest>()
            val error = passwordError(request.newPassword)
            if (error != null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
                return@post
            }
            if (!call.checkCurrentPassword(userId, request.currentPassword)) return@post

            val passwordHash = withContext(Dispatchers.Default) { PasswordHasher.hash(request.newPassword) }
            users.updatePassword(userId, passwordHash)
            passwordChecks.succeeded(userId.toString())
            sessions.deleteOthers(userId, checkNotNull(call.sessionToken()))
            call.respond(HttpStatusCode.NoContent)
        }
    }

    // Three steps: a code to the current email, then the new email, then a code to it
    route("/api/auth/email") {
        post("/change") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ChangeEmailRequest>()
            val email = request.email.trim()
            if (!isValidEmail(email)) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("email is not valid"))
                return@post
            }
            if (!call.checkCurrentPassword(userId, request.password)) return@post
            val emailHash = emails.hash(email)
            val user = users.findByEmailHash(emailHash)
            if (user?.id != userId) {
                passwordChecks.failed(userId.toString())
                call.respond(HttpStatusCode.Forbidden, ErrorResponse("email does not match the account"))
                return@post
            }
            passwordChecks.succeeded(userId.toString())

            val code = codes.newCode()
            val language = EmailLanguage.of(request.language ?: user.language)
            if (!call.sendCode(mailer, email, emailHash, language, code, CodePurpose.CHANGE_EMAIL)) return@post

            val token = SessionToken.generate()
            val now = clock.instant()
            operations.start(
                tokenHash = SessionToken.hash(token),
                operation = AccountOperation.CHANGE_EMAIL,
                userId = userId,
                step = AccountStep.CURRENT_CODE,
                emailHash = emailHash,
                language = language.code,
                codeHash = codes.hash(code),
                expiresAt = now.plus(CODE_LIFETIME),
                now = now,
            )
            call.respond(HttpStatusCode.Accepted, operationResponse(token))
        }

        post("/verify-current") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<CodeRequest>()
            val operation = findEmailChange(request.operationToken, userId)
            if (!call.checkCode(operation, AccountStep.CURRENT_CODE, request.code)) return@post
            operations.moveTo(checkNotNull(operation).id, AccountStep.NEW_EMAIL, null, clock.instant().plus(CODE_LIFETIME))
            call.respond(HttpStatusCode.NoContent)
        }

        // An email already in use gets a notice instead of the code, and the answer is the same.
        // Once the current email is proven, another new one can be typed in place of a mistyped one
        post("/new") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<NewEmailRequest>()
            val operation = findEmailChange(request.operationToken, userId)
            val email = request.email.trim()
            val emailHash = emails.hash(email)
            when {
                operation == null -> call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
                operation.step != AccountStep.NEW_EMAIL && operation.step != AccountStep.NEW_CODE ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse(WRONG_STEP))

                !isValidEmail(email) -> call.respond(HttpStatusCode.BadRequest, ErrorResponse("email is not valid"))
                users.findByEmailHash(emailHash)?.id == userId ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("new email is the current one"))

                else -> {
                    val code = if (users.emailInUse(emailHash)) null else codes.newCode()
                    val language = EmailLanguage.of(request.language ?: operation.language)
                    if (!call.sendCode(mailer, email, emailHash, language, code, CodePurpose.NEW_EMAIL)) return@post
                    operations.moveTo(
                        operation.id,
                        AccountStep.NEW_CODE,
                        code?.let(codes::hash),
                        clock.instant().plus(CODE_LIFETIME),
                        emailHash,
                    )
                    call.respond(HttpStatusCode.Accepted, operationResponse(request.operationToken))
                }
            }
        }

        // Only now the new email is saved, if nobody took it in the meantime
        post("/verify-new") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<CodeRequest>()
            val operation = findEmailChange(request.operationToken, userId)
            if (!call.checkCode(operation, AccountStep.NEW_CODE, request.code)) return@post
            operations.delete(checkNotNull(operation).id)
            if (!users.updateEmailHash(userId, operation.emailHash)) {
                call.respond(HttpStatusCode.Conflict, ErrorResponse("email already in use"))
                return@post
            }
            sessions.deleteOthers(userId, checkNotNull(call.sessionToken()))
            call.respond(HttpStatusCode.NoContent)
        }

        // Another code to the address of the current step, replacing the previous one
        post("/resend") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<ResendCodeRequest>()
            val operation = findEmailChange(request.operationToken, userId)
            val email = request.email.trim()
            when {
                operation == null -> call.respond(HttpStatusCode.Gone, ErrorResponse("code has expired"))
                operation.step != AccountStep.CURRENT_CODE && operation.step != AccountStep.NEW_CODE ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse(WRONG_STEP))

                emails.hash(email) != operation.emailHash ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("email does not match"))

                else -> {
                    val toNewEmail = operation.step == AccountStep.NEW_CODE
                    val code = if (toNewEmail && users.emailInUse(operation.emailHash)) null else codes.newCode()
                    val purpose = if (toNewEmail) CodePurpose.NEW_EMAIL else CodePurpose.CHANGE_EMAIL
                    val language = EmailLanguage.of(request.language ?: operation.language)
                    if (!call.sendCode(mailer, email, operation.emailHash, language, code, purpose)) return@post
                    operations.moveTo(operation.id, operation.step, code?.let(codes::hash), clock.instant().plus(CODE_LIFETIME))
                    call.respond(HttpStatusCode.Accepted, operationResponse(request.operationToken))
                }
            }
        }
    }
}

private fun operationResponse(token: String) =
    OperationResponse(token, RESEND_INTERVAL.seconds, CODE_LIFETIME.seconds)
