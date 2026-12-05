package dev.pokegame.auth

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.sessions.sessionToken
import dev.pokegame.users.User
import dev.pokegame.users.UserRepository
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

// Not data classes, so that printing a request never shows the password
@Serializable
class RegisterRequest(val username: String, val email: String, val password: String)

@Serializable
class LoginRequest(val username: String, val password: String)

@Serializable
data class UserResponse(val id: Long, val username: String)

/** The token goes in `Authorization: Bearer <token>` on every later request. */
@Serializable
class SessionResponse(val token: String, val user: UserResponse)

private const val MIN_PASSWORD_LENGTH = 8
private const val MAX_EMAIL_LENGTH = 254
private val usernamePattern = Regex("[A-Za-z0-9_]{3,30}")
private val emailPattern = Regex("""[^@\s]+@[^@\s]+\.[^@\s]+""")

fun Route.authRoutes(users: UserRepository, emails: EmailHasher, sessions: SessionRepository) {
    route("/api/auth") {
        // Registering also logs the user in
        post("/register") {
            val request = call.receive<RegisterRequest>()
            val error = validate(request)
            if (error != null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
                return@post
            }

            val passwordHash = withContext(Dispatchers.Default) { PasswordHasher.hash(request.password) }
            val user = users.create(request.username, emails.hash(request.email), passwordHash)
            if (user == null) {
                call.respond(HttpStatusCode.Conflict, ErrorResponse("username or email already in use"))
                return@post
            }

            call.respond(HttpStatusCode.Created, SessionResponse(sessions.create(user.id), user.toResponse()))
        }

        post("/login") {
            val request = call.receive<LoginRequest>()
            val user = users.findByUsername(request.username)
            val matches = withContext(Dispatchers.Default) {
                PasswordHasher.matches(request.password, user?.passwordHash)
            }
            if (user == null || !matches) {
                call.respond(HttpStatusCode.Unauthorized, ErrorResponse("invalid username or password"))
                return@post
            }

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

private fun validate(request: RegisterRequest): String? {
    val email = request.email.trim()
    return when {
        !usernamePattern.matches(request.username) ->
            "username must have 3 to 30 letters, digits or underscores"

        email.length > MAX_EMAIL_LENGTH || !emailPattern.matches(email) -> "email is not valid"

        request.password.length < MIN_PASSWORD_LENGTH ->
            "password must have at least $MIN_PASSWORD_LENGTH characters"

        request.password.toByteArray().size > PasswordHasher.MAX_BYTES ->
            "password must not exceed ${PasswordHasher.MAX_BYTES} bytes"

        else -> null
    }
}

private fun User.toResponse() = UserResponse(id, username)
