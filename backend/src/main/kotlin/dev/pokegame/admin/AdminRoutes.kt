package dev.pokegame.admin

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.auth.LoginLimiter
import dev.pokegame.auth.PasswordHasher
import dev.pokegame.auth.respondLimit
import dev.pokegame.captures.PokemonDetails
import dev.pokegame.captures.errorCode
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.HeldItemRepository
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.sessions.ADMIN_CONFIRMATION
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireAdmin
import dev.pokegame.users.Role
import dev.pokegame.shop.BallCatalog
import dev.pokegame.users.UserRepository
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.Limits
import dev.pokegame.workshop.WorkshopCatalog
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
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
    val heldItems: HeldItemRepository,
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
            val admin = call.requireAdmin(sessions, clock) ?: return@put
            val targetId = call.parameters["id"]?.toLongOrNull()
            val requested = call.receive<RoleRequest>().role
            val role = Role.entries.firstOrNull { it.name == requested }
            if (role == null || role == Role.ADMIN) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("role must be USER or TESTER"))
                return@put
            }
            when (targetId?.let { admins.changeRole(admin.userId, it, role) } ?: RoleChange.NOT_FOUND) {
                RoleChange.CHANGED -> call.respond(HttpStatusCode.NoContent)
                RoleChange.NOT_FOUND -> call.respond(HttpStatusCode.NotFound, ErrorResponse("user not found"))
                RoleChange.TARGET_IS_ADMIN -> call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("the role of an admin cannot be changed", "TARGET_IS_ADMIN"),
                )
            }
        }

        // The items to hold of an account that are not berries, as there is only one of each to give
        get("/users/{id}/items") {
            call.requireAdmin(sessions, clock) ?: return@get
            val userId = call.targetId()?.takeIf { users.findById(it) != null }
                ?: return@get call.respond(HttpStatusCode.NotFound, ErrorResponse("user not found"))
            call.respond(OwnedObjectsResponse(access.heldItems.objects(userId)))
        }

        // Gives or takes a ball, a berry, a Workshop item or an item to hold, as much as fits or as there is
        post("/users/{id}/items") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val request = call.receive<ItemRequest>()
            val give = call.requireOperation(request.operation) ?: return@post
            if (request.quantity !in 1..maxItemsOf(request.itemId)) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse(
                        "itemId must be a ball, a berry, a Workshop item or an item to hold and quantity between 1 " +
                            "and ${Limits.MAX_ITEMS}, or 1 for an item to hold that is not a berry",
                    ),
                )
                return@post
            }
            val outcome = call.targetId()?.let { admins.changeItem(admin.userId, it, request.itemId, request.quantity, give) }
            call.respondOutcome(outcome) { call.respond(AppliedResponse(it.applied, it.total, maxItemsOf(request.itemId).toLong())) }
        }

        // Gives or takes pokédollars or shiny tokens, as much as fits or as there is
        post("/users/{id}/money") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val request = call.receive<MoneyRequest>()
            val give = call.requireOperation(request.operation) ?: return@post
            val currency = Currency.of(request.currency)
            if (currency == null || request.quantity !in 1..currency.max) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse(
                        "currency must be pokedollars (1 to ${Limits.MAX_POKEDOLLARS}) " +
                            "or shinyTokens (1 to ${Limits.MAX_SHINY_TOKENS})",
                    ),
                )
                return@post
            }
            val outcome = call.targetId()?.let { admins.changeMoney(admin.userId, it, currency, request.quantity, give) }
            call.respondOutcome(outcome) { call.respond(AppliedResponse(it.applied, it.total, currency.max)) }
        }

        // Adds a first generation Pokémon at a level in the first free slot, without paying anything;
        // 409 when it is unique and already owned, the Boxes are full or the item it holds is already owned
        post("/users/{id}/pokemon") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val request = call.receive<PokemonRequest>()
            if (request.pokemonId !in 1..MAX_ADMIN_POKEMON_ID) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("pokemonId must be between 1 and $MAX_ADMIN_POKEMON_ID"))
                return@post
            }
            val level = request.level
            if (level == null || level !in MIN_ADMIN_LEVEL..MAX_LEVEL) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("level must be between $MIN_ADMIN_LEVEL and $MAX_LEVEL"))
                return@post
            }
            if (request.quantity !in 1..Limits.MAX_ITEMS) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("quantity must be between 1 and ${Limits.MAX_ITEMS}"))
                return@post
            }
            val details = request.details()
            val code = details.errorCode(request.pokemonId, level, request.quantity)
            if (code != null) {
                call.respond(HttpStatusCode.BadRequest, CodedErrorResponse("the Pokémon data is not valid: $code", code))
                return@post
            }
            val outcome = call.targetId()?.let {
                admins.addPokemon(admin.userId, it, request.pokemonId, level, request.shiny, request.quantity.toInt(), details)
            }
            call.respondOutcome(outcome) { call.respond(HttpStatusCode.Created) }
        }

        // Gives or takes many resources at once, as much of each as fits or as there is
        post("/users/{id}/batch") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val request = call.receive<BatchRequest>()
            val give = call.requireOperation(request.operation) ?: return@post
            val resources = request.resources.map { it.toResource(give) }
            val error = batchError(resources)
            if (error != null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
                return@post
            }
            val outcome = call.targetId()?.let { admins.changeBatch(admin.userId, it, resources.filterNotNull(), give) }
            call.respondOutcome(outcome) { call.respond(it.toResponse()) }
        }

        // The last batch sent to each account
        get("/batches") {
            call.requireAdmin(sessions, clock) ?: return@get
            call.respond(SentBatchesResponse(admins.sentBatches(SENT_BATCHES)))
        }

        post("/users/{id}/reset") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val outcome = call.targetId()?.let { admins.reset(admin.userId, it) }
            call.respondOutcome(outcome) { call.respond(HttpStatusCode.NoContent) }
        }

        // The admin's own account
        put("/me/always-shiny") {
            val admin = call.requireAdmin(sessions, clock) ?: return@put
            admins.setAlwaysShiny(admin.userId, call.receive<AlwaysShinyRequest>().enabled)
            call.respond(HttpStatusCode.NoContent)
        }

        post("/me/unlock-all") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            admins.unlockAll(admin.userId)
            call.respond(HttpStatusCode.NoContent)
        }

        // The same as resetting the own account
        post("/me/lock-all") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            admins.reset(admin.userId, admin.userId)
            call.respond(HttpStatusCode.NoContent)
        }

        get("/history") {
            call.requireAdmin(sessions, clock) ?: return@get
            val parameters = call.request.queryParameters
            val adminName = parameters["admin"].orEmpty().trim()
            val targetName = parameters["target"].orEmpty().trim()
            val before = parameters["before"]?.let { it.toLongOrNull() ?: -1 }
            val limit = parameters["limit"]?.toIntOrNull() ?: DEFAULT_HISTORY_PAGE
            if (
                (before != null && before < 1) || limit !in 1..MAX_HISTORY_PAGE ||
                adminName.length > USERNAME_MAX_LENGTH || targetName.length > USERNAME_MAX_LENGTH
            ) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("admin, target, before or limit is not valid"))
                return@get
            }
            val page = admins.history(adminName, targetName, before, limit)
            call.respond(HistoryResponse(page.entries.map { it.toJson() }, page.nextBefore))
        }
    }
}

@Serializable
data class ItemRequest(val itemId: String, val quantity: Int, val operation: String)

/** The ids of the items to hold but the berries */
@Serializable
data class OwnedObjectsResponse(val objects: List<String>)

/** The most of [itemId] an account can have, 0 when there is no such item. */
private fun maxItemsOf(itemId: String): Int = when {
    HeldItemCatalog.isObject(itemId) -> 1
    BallCatalog.isGameItem(itemId) || WorkshopCatalog.isWorkshopItem(itemId) || HeldItemCatalog.item(itemId) != null ->
        Limits.MAX_ITEMS
    else -> 0
}

@Serializable
data class MoneyRequest(val currency: String, val quantity: Long, val operation: String)

@Serializable
data class PokemonRequest(
    val pokemonId: Int,
    val shiny: Boolean = false,
    val level: Int? = null,
    val quantity: Long = 1,
    val experience: Int? = null,
    val gender: String? = null,
    val nickname: String? = null,
    val nature: String? = null,
    val ability: String? = null,
    val moves: List<String?>? = null,
    val points: List<Int>? = null,
    val heldItem: String? = null,
) {
    fun details() = PokemonDetails(experience, gender, nickname, nature, ability, moves, points, heldItem)
}

/**
 * One of [itemId], [currency] or [pokemonId] says what the line is; [shiny] and [level] only go with
 * a Pokémon, and [level] only counts when it is given.
 */
@Serializable
data class BatchResourceRequest(
    val itemId: String? = null,
    val currency: String? = null,
    val pokemonId: Int? = null,
    val shiny: Boolean = false,
    val quantity: Long,
    val level: Int? = null,
    val experience: Int? = null,
    val gender: String? = null,
    val nickname: String? = null,
    val nature: String? = null,
    val ability: String? = null,
    val moves: List<String?>? = null,
    val points: List<Int>? = null,
    val heldItem: String? = null,
)

@Serializable
data class BatchRequest(val operation: String, val resources: List<BatchResourceRequest>)

/**
 * Each line has what was asked for, as in the request, and `applied`: how many changed hands. A
 * Pokémon that came without its item, which the account already had, has `heldItemSkipped`.
 */
@Serializable
data class BatchResponse(val resources: List<JsonObject>)

@Serializable
data class SentBatchesResponse(val batches: List<SentBatch>)

/** The most lines a batch may have, and the most Pokémon copies among them all. */
const val MAX_BATCH_RESOURCES = 500
const val MAX_BATCH_POKEMON = 2000

/** Accounts the list of last batches shows */
private const val SENT_BATCHES = 5

fun List<BatchLine>.toResponse() = BatchResponse(
    map {
        val skipped = if (it.heldItemSkipped) mapOf("heldItemSkipped" to JsonPrimitive(true)) else emptyMap()
        JsonObject(it.resource.toJson(it.resource.quantity) + ("applied" to JsonPrimitive(it.applied)) + skipped)
    },
)

/**
 * The line asked for, or null when it names nothing that exists or its quantity is not valid, or
 * when a Pokémon to give has no valid level.
 */
internal fun BatchResourceRequest.toResource(giving: Boolean = true): BatchResource? {
    if (listOfNotNull(itemId, currency, pokemonId).size != 1) return null
    return when {
        itemId != null -> BatchResource.Item(itemId, quantity).takeIf { quantity in 1..maxItemsOf(itemId) }
        currency != null -> Currency.of(currency)?.let { found ->
            BatchResource.Money(found, quantity).takeIf { quantity in 1..found.max }
        }
        else -> {
            val details = PokemonDetails(experience, gender, nickname, nature, ability, moves, points, heldItem)
                .takeIf { giving } ?: PokemonDetails()
            BatchResource.Pokemon(pokemonId!!, shiny, level.takeIf { giving }, quantity, details).takeIf {
                pokemonId in 1..MAX_ADMIN_POKEMON_ID && quantity in 1..Limits.MAX_ITEMS &&
                    (!giving || level in MIN_ADMIN_LEVEL..MAX_LEVEL && details.errorCode(pokemonId, level!!, quantity) == null)
            }
        }
    }
}

/** What is wrong with a batch, or null when it can be applied. */
internal fun batchError(
    resources: List<BatchResource?>,
    minLines: Int = 1,
    maxPokemon: Int = MAX_BATCH_POKEMON,
): String? {
    if (resources.size !in minLines..MAX_BATCH_RESOURCES) {
        return "a batch has $minLines to $MAX_BATCH_RESOURCES resources"
    }
    val valid = resources.filterNotNull()
    if (valid.size != resources.size) return "a resource or its quantity is not valid"
    val different = valid.map { it.toJson(0) }.toSet()
    if (different.size != valid.size) return "a resource comes twice"
    val pokemon = valid.filterIsInstance<BatchResource.Pokemon>().sumOf { it.quantity }
    return if (pokemon > maxPokemon) "a batch has at most $maxPokemon Pokémon" else null
}

@Serializable
data class AlwaysShinyRequest(val enabled: Boolean)

/** How much really changed hands, how much there is now and the most there can be. */
@Serializable
data class AppliedResponse(val applied: Long, val total: Long, val max: Long)

/** Each entry has id, createdAt, adminName, targetName and action, plus the details of the action. */
@Serializable
data class HistoryResponse(val entries: List<JsonObject>, val nextBefore: Long?)

/** Entries a page of the history may hold. */
const val MAX_HISTORY_PAGE = 50

private const val DEFAULT_HISTORY_PAGE = 20

/** The admin panel adds first generation Pokémon only. */
private const val MAX_ADMIN_POKEMON_ID = 151

/** The lowest level an admin may give */
private const val MIN_ADMIN_LEVEL = 2

private const val USERNAME_MAX_LENGTH = 30

private fun HistoryEntry.toJson() = buildJsonObject {
    put("id", id)
    put("createdAt", createdAt)
    put("adminName", adminName)
    put("targetName", targetName)
    put("action", action)
    details.forEach { (key, value) -> put(key, value) }
}

/** The id of the account in the path, or null when it is not a number (and so no account). */
private fun RoutingCall.targetId(): Long? = parameters["id"]?.toLongOrNull()

/** True to give, false to take, or null after answering 400. */
private suspend fun RoutingCall.requireOperation(operation: String): Boolean? = when (operation) {
    "give" -> true
    "remove" -> false
    else -> {
        respond(HttpStatusCode.BadRequest, ErrorResponse("operation must be give or remove"))
        null
    }
}

/** Answers what went wrong, or runs [done] with the result; a missing [outcome] is a missing account. */
internal suspend fun <T> RoutingCall.respondOutcome(outcome: AdminOutcome<T>?, done: suspend (T) -> Unit) {
    when (outcome) {
        is AdminOutcome.Done -> done(outcome.value)
        null, AdminOutcome.NotFound -> respond(HttpStatusCode.NotFound, ErrorResponse("user not found"))
        AdminOutcome.TargetIsAdmin ->
            respond(HttpStatusCode.Conflict, CodedErrorResponse("another admin cannot be changed", "TARGET_IS_ADMIN"))
        AdminOutcome.AlreadyOwned ->
            respond(HttpStatusCode.Conflict, CodedErrorResponse("that Pokémon is unique and already owned", "ALREADY_OWNED"))
        AdminOutcome.BoxesFull ->
            respond(HttpStatusCode.Conflict, CodedErrorResponse("there is no room left in the Boxes", "BOXES_FULL"))
        AdminOutcome.ItemOwned ->
            respond(HttpStatusCode.Conflict, CodedErrorResponse("the account already has that item", "HELD_ITEM_OWNED"))
    }
}
