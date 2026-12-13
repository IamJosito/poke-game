package dev.pokegame.admin

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireAdmin
import dev.pokegame.sessions.requireTester
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondBytes
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import java.time.Clock
import java.time.Instant
import java.time.temporal.ChronoUnit

@Serializable
data class SetRequest(
    val name: String,
    val icon: String,
    val resources: List<BatchResourceRequest>,
    val limit: LimitBody? = null,
)

@Serializable
data class StartingBatchRequest(val resources: List<BatchResourceRequest>)

/** [iconUrl] is where the copy of a sprite is served, or the asset path of an icon of the game. */
@Serializable
data class SetResponse(
    val id: Long,
    val name: String,
    val icon: String,
    val iconUrl: String,
    val resources: List<JsonObject>,
    val limit: LimitBody,
    val expired: Boolean,
)

@Serializable
data class SetsResponse(val sets: List<SetResponse>)

/** A set as a TESTER sees it. The instants are ISO 8601. */
@Serializable
data class TesterSetResponse(
    val id: Long,
    val name: String,
    val icon: String,
    val iconUrl: String,
    val resources: List<JsonObject>,
    val limit: LimitBody,
    val usesLeft: Int,
    val periodStartedAt: String?,
    val resetsAt: String?,
    val expiresAt: String?,
)

/** [now] is the server's time, which the countdowns start from. */
@Serializable
data class TesterSetsResponse(val now: String, val sets: List<TesterSetResponse>)

/** Each line of [resources] has its `applied`, as in [BatchResponse]. */
@Serializable
data class TesterApplyResponse(val now: String, val set: TesterSetResponse, val resources: List<JsonObject>)

@Serializable
data class StartingBatchResponse(val resources: List<JsonObject>)

const val MAX_SET_NAME_LENGTH = 40

/** The most Pokémon copies the starting batch may give. */
const val MAX_STARTING_POKEMON = 100

private fun List<BatchResource>.toJsonLines() = map { it.toJson(it.quantity) }

private val BatchSet.iconUrl get() = iconId?.let { "/api/set-icons/$it" } ?: assetPath(icon).orEmpty()

private fun BatchSet.toResponse(now: Instant) =
    SetResponse(id, name, icon, iconUrl, resources.toJsonLines(), limit.toBody(), limit.isExpired(now))

private fun TesterSet.toResponse() = TesterSetResponse(
    set.id,
    set.name,
    set.icon,
    set.iconUrl,
    set.resources.toJsonLines(),
    set.limit.toBody(),
    period.usesLeft,
    period.startedAt?.toString(),
    period.resetsAt?.toString(),
    period.expiresAt?.toString(),
)

/** The time of this clock, to the millisecond, as the database keeps it unchanged. */
private fun Clock.now(): Instant = instant().truncatedTo(ChronoUnit.MILLIS)

/**
 * The saved batches and the starting batch, only for a confirmed ADMIN, the sets a TESTER may
 * apply to their account within their limit, and the copies of the sprites used as icons, which
 * anyone can see.
 */
fun Route.batchSetRoutes(
    sessions: SessionRepository,
    admins: AdminRepository,
    sets: BatchSetRepository,
    icons: IconDownloader,
    clock: Clock,
) {
    route("/api/admin/sets") {
        get {
            call.requireAdmin(sessions, clock) ?: return@get
            val now = clock.now()
            call.respond(SetsResponse(sets.sets().map { it.toResponse(now) }))
        }

        post {
            call.requireAdmin(sessions, clock) ?: return@post
            val set = call.requireSet() ?: return@post
            if (!call.keepIcon(set.icon, sets, icons)) return@post
            val created = sets.create(set.name, set.icon, set.resources, set.limit ?: SetLimit.DEFAULT)
            call.respond(HttpStatusCode.Created, created.toResponse(clock.now()))
        }

        put("/{id}") {
            call.requireAdmin(sessions, clock) ?: return@put
            val set = call.requireSet() ?: return@put
            val id = call.setId()?.takeIf { sets.find(it) != null } ?: return@put call.respondSetNotFound()
            if (!call.keepIcon(set.icon, sets, icons)) return@put
            val updated = sets.update(id, set.name, set.icon, set.resources, set.limit)
                ?: return@put call.respondSetNotFound()
            call.respond(updated.toResponse(clock.now()))
        }

        delete("/{id}") {
            call.requireAdmin(sessions, clock) ?: return@delete
            if (call.setId()?.let { sets.delete(it) } != true) return@delete call.respondSetNotFound()
            call.respond(HttpStatusCode.NoContent)
        }

        // Gives the set to the admin's own account, as much of each as fits
        post("/{id}/apply") {
            val admin = call.requireAdmin(sessions, clock) ?: return@post
            val set = call.setId()?.let { sets.find(it) } ?: return@post call.respondSetNotFound()
            val outcome = admins.changeBatch(admin.userId, admin.userId, set.resources, give = true)
            call.respondOutcome(outcome) { call.respond(it.toResponse()) }
        }
    }

    route("/api/tester/sets") {
        get {
            val userId = call.requireTester(sessions) ?: return@get
            val now = clock.now()
            call.respond(TesterSetsResponse(now.toString(), sets.testerSets(userId, now).map { it.toResponse() }))
        }

        post("/{id}/apply") {
            val userId = call.requireTester(sessions) ?: return@post
            val id = call.setId() ?: return@post call.respondSetNotFound()
            val now = clock.now()
            var claim: Claim = Claim.NotFound
            val lines = admins.claimBatch(userId) {
                claim = sets.takeUse(id, userId, now)
                (claim as? Claim.Taken)?.set?.set?.resources
            }
            when (val result = claim) {
                Claim.NotFound -> call.respondSetNotFound()
                Claim.NoUses ->
                    call.respond(HttpStatusCode.Conflict, CodedErrorResponse("no uses left", "NO_USES"))
                is Claim.Taken -> call.respond(
                    TesterApplyResponse(
                        now.toString(),
                        result.set.toResponse(),
                        checkNotNull(lines).toResponse().resources,
                    ),
                )
            }
        }
    }

    route("/api/admin/starting-batch") {
        get {
            call.requireAdmin(sessions, clock) ?: return@get
            call.respond(StartingBatchResponse(sets.starting().toJsonLines()))
        }

        put {
            call.requireAdmin(sessions, clock) ?: return@put
            val requested = call.receive<StartingBatchRequest>().resources
            val resources = call.requireResources(requested, minLines = 0, maxPokemon = MAX_STARTING_POKEMON)
                ?: return@put
            sets.saveStarting(resources)
            call.respond(StartingBatchResponse(resources.toJsonLines()))
        }
    }

    get("/api/set-icons/{id}") {
        val icon = call.setId()?.let { sets.icon(it) }
            ?: return@get call.respond(HttpStatusCode.NotFound, ErrorResponse("icon not found"))
        // An SVG must not run anything when opened on its own
        call.response.header("X-Content-Type-Options", "nosniff")
        call.response.header("Content-Security-Policy", "sandbox")
        // The copy of a sprite never changes
        call.response.header(HttpHeaders.CacheControl, "public, max-age=31536000, immutable")
        call.respondBytes(icon.bytes, io.ktor.http.ContentType.parse(icon.contentType))
    }
}

/** A set to save; a null [limit] was not sent. */
private class NewSet(val name: String, val icon: String, val resources: List<BatchResource>, val limit: SetLimit?)

private fun RoutingCall.setId(): Long? = parameters["id"]?.toLongOrNull()

private suspend fun RoutingCall.respondSetNotFound() =
    respond(HttpStatusCode.NotFound, CodedErrorResponse("set not found", "SET_NOT_FOUND"))

private suspend fun RoutingCall.respondInvalidIcon(message: String) =
    respond(HttpStatusCode.BadRequest, CodedErrorResponse(message, "INVALID_ICON"))

/** The set of the body, or null after answering 400. */
private suspend fun RoutingCall.requireSet(): NewSet? {
    val request = receive<SetRequest>()
    val name = request.name.trim()
    if (name.length !in 1..MAX_SET_NAME_LENGTH) {
        respond(
            HttpStatusCode.BadRequest,
            CodedErrorResponse("name must have 1 to $MAX_SET_NAME_LENGTH characters", "EMPTY_NAME"),
        )
        return null
    }
    val resources = requireResources(request.resources) ?: return null
    if (!isValidIcon(request.icon)) {
        respondInvalidIcon("icon must be game: or sprites: followed by the path of a png, gif or svg")
        return null
    }
    val limit = request.limit?.toLimit()
    if (request.limit != null && limit == null) {
        respond(HttpStatusCode.BadRequest, CodedErrorResponse("limit is not valid", "INVALID_LIMIT"))
        return null
    }
    return NewSet(name, request.icon, resources, limit)
}

/** The lines asked for, or null after answering 400. */
private suspend fun RoutingCall.requireResources(
    requested: List<BatchResourceRequest>,
    minLines: Int = 1,
    maxPokemon: Int = MAX_BATCH_POKEMON,
): List<BatchResource>? {
    val resources = requested.map { it.toResource() }
    val error = batchError(resources, minLines, maxPokemon)
    if (error != null) {
        respond(HttpStatusCode.BadRequest, CodedErrorResponse(error, "INVALID_RESOURCE"))
        return null
    }
    return resources.filterNotNull()
}

/** Copies the sprite of [icon] unless it is here already; false after answering why it cannot be. */
private suspend fun RoutingCall.keepIcon(icon: String, sets: BatchSetRepository, icons: IconDownloader): Boolean {
    val path = spritePath(icon) ?: return true
    if (sets.hasIcon(path)) return true
    val bytes = try {
        icons.download(path)
    } catch (_: IconUnavailableException) {
        ByteArray(0)
    }
    if (bytes.isEmpty()) {
        respond(HttpStatusCode.BadGateway, CodedErrorResponse("the icon could not be downloaded", "ICON_UNAVAILABLE"))
        return false
    }
    if (bytes.size > MAX_ICON_BYTES) {
        respondInvalidIcon("an icon has at most ${MAX_ICON_BYTES / 1024} KB")
        return false
    }
    sets.saveIcon(path, iconContentType(path).toString(), bytes)
    return true
}
