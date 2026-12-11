package dev.pokegame.admin

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.auth.LoginLimiter
import dev.pokegame.auth.PasswordHasher
import dev.pokegame.auth.respondLimit
import dev.pokegame.sessions.ADMIN_CONFIRMATION
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireAdmin
import dev.pokegame.users.Role
import dev.pokegame.users.UserRepository
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.time.Clock

// Not a data class, so that printing a request never shows the password
@Serializable
class ConfirmRequest(val password: String)

/** ISO 8601 instant until when the session may use the panel, or null when it may not. */
@Serializable
data class ConfirmResponse(val expiresAt: String?)

@Serializable
data class UsersResponse(val users: List<AdminUser>, val total: Long)

@Serializable
data class RoleRequest(val role: String)

/** Accounts a page of the user list may hold. */
const val MAX_USERS_PAGE = 50

private const val DEFAULT_USERS_PAGE = 20

/** What the admin routes need besides users and sessions. */
class AdminAccess(
    val admins: AdminRepository,
    /** Wrong passwords of each admin, keyed by user id */
    val confirmations: LoginLimiter,
    val clock: Clock,
)

/**
 * The admin panel. Every route needs an ADMIN; all but the confirmation itself also need the
 * password typed again in this session within [ADMIN_CONFIRMATION].
 */
fun Route.adminRoutes(users: UserRepository, sessions: SessionRepository, access: AdminAccess) {
    val admins = access.admins
    val clock = access.clock

    route("/api/admin") {
        get("/confirm") {
            val admin = call.requireAdmin(sessions, clock, confirmed = false) ?: return@get
            val expiresAt = admin.confirmedUntil?.takeIf { it.isAfter(clock.instant()) }
            call.respond(ConfirmResponse(expiresAt?.toString()))
        }

        post("/confirm") {
            val admin = call.requireAdmin(sessions, clock, confirmed = false) ?: return@post
            val key = admin.userId.toString()
            val retryAfter = access.confirmations.retryAfterSeconds(key)
            if (retryAfter != null) {
                call.respondLimit("too many wrong passwords, try again later", retryAfter)
                return@post
            }

            val request = call.receive<ConfirmRequest>()
            val user = checkNotNull(users.findById(admin.userId)) { "A session outlived its user" }
            val matches = withContext(Dispatchers.Default) { PasswordHasher.matches(request.password, user.passwordHash) }
            if (!matches) {
                access.confirmations.failed(key)
                // Never 401, which would log the app out
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("wrong password"))
                return@post
            }

            access.confirmations.succeeded(key)
            val until = clock.instant().plus(ADMIN_CONFIRMATION)
            sessions.confirmAdmin(admin.token, until)
            call.respond(ConfirmResponse(until.toString()))
        }

        get("/users") {
            val admin = call.requireAdmin(sessions, clock) ?: return@get
            val parameters = call.request.queryParameters
            val search = parameters["query"].orEmpty().trim()
            val offset = parameters["offset"]?.toLongOrNull() ?: 0
            val limit = parameters["limit"]?.toIntOrNull() ?: DEFAULT_USERS_PAGE
            if (offset < 0 || limit !in 1..MAX_USERS_PAGE || search.length > USERNAME_MAX_LENGTH) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("offset, limit or query is not valid"))
                return@get
            }
            val page = admins.users(admin.userId, search, offset, limit)
            call.respond(UsersResponse(page.users, page.total))
        }

        put("/users/{id}/role") {
            call.requireAdmin(sessions, clock) ?: return@put
            val targetId = call.parameters["id"]?.toLongOrNull()
            val requested = call.receive<RoleRequest>().role
            val role = Role.entries.firstOrNull { it.name == requested }
            if (role == null || role == Role.ADMIN) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("role must be USER or TESTER"))
                return@put
            }
            when (targetId?.let { admins.changeRole(it, role) } ?: RoleChange.NOT_FOUND) {
                RoleChange.CHANGED -> call.respond(HttpStatusCode.NoContent)
                RoleChange.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("user not found"))
                RoleChange.TARGET_IS_ADMIN -> call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("the role of an admin cannot be changed", "TARGET_IS_ADMIN"),
                )
            }
        }
    }
}

private const val USERNAME_MAX_LENGTH = 30
