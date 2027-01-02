package dev.pokegame.battle

import dev.pokegame.CodedErrorResponse
import dev.pokegame.reputation.ReputationConfig
import dev.pokegame.reputation.ReputationTier
import dev.pokegame.reputation.tierMultiplier
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

/** A zone and whether the user has it [open]; [isNew] until they have seen it so. */
@Serializable
data class ZoneResponse(
    val id: String,
    val number: Int,
    val minLevel: Int,
    val maxLevel: Int,
    val reputation: Int,
    val types: List<String>,
    val legendaries: Boolean,
    val open: Boolean,
    val isNew: Boolean,
    val difficulty: Difficulty,
    val maxPokemon: Int,
    val trainers: List<String>,
)

/** The type to put a lure of in a zone */
@Serializable
data class LureRequest(val type: String)

/** The species the whistle can call in a zone */
@Serializable
data class WhistleResponse(val species: List<Int>)

/**
 * [lures], the type of the lure of each zone that has one, and [whistlesLeft], the uses of the whistle today,
 * only come with the upgrade. [streakBonus] is the percentage of extra money that [streak], the trainers beaten in a row, gives now. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class ZonesResponse(
    val reputationLevel: Int,
    val streak: Int,
    val streakBonus: Int,
    val zones: List<ZoneResponse>,
    /** What the reputation earned is multiplied by with [streak], in tenths, as in [reputationTiers] */
    val reputationMultiplier: Int,
    val reputationTiers: List<ReputationTier>,
    /** How far the multiplier of the captures and of the arcade goes, past its tiers */
    val maxReputationMultiplier: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val lures: Map<String, String>? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val whistlesLeft: Int? = null,
)

private fun BattleZones.toResponse(progress: ZoneProgress) = ZonesResponse(
    progress.reputationLevel,
    progress.streak,
    streak.of(progress.streak),
    zones.map {
        ZoneResponse(
            it.id,
            it.number,
            it.minLevel,
            it.maxLevel,
            it.reputation,
            it.types,
            hasLegendaries(it),
            open = it.id in progress.open,
            isNew = it.id in progress.new,
            it.difficulty,
            it.maxPokemon,
            it.trainers,
        )
    },
    tierMultiplier(progress.streak),
    ReputationConfig.TIERS,
    ReputationConfig.MAX_MULTIPLIER_TENTHS,
    progress.lures,
    progress.whistlesLeft,
)

/** The zones of the battles for an account; visitors do not fight. */
fun Route.zoneRoutes(repository: ZoneRepository, zones: BattleZones, sessions: SessionRepository) {
    route("/api/battles/zones") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(zones.toResponse(repository.progress(userId)))
        }

        post("/seen") {
            val userId = call.requireUserId(sessions) ?: return@post
            repository.see(userId)
            call.respond(HttpStatusCode.NoContent)
        }

        put("/{id}/lure") {
            val userId = call.requireUserId(sessions) ?: return@put
            val zone = zones.zone(call.parameters["id"].orEmpty()) ?: return@put call.respondNoZone()
            val type = runCatching { call.receive<LureRequest>() }.getOrNull()?.type.orEmpty()
            when (repository.lure(userId, zone, type)) {
                LureResult.PUT -> call.respond(HttpStatusCode.NoContent)
                LureResult.NOT_OWNED -> call.respondNotOwned()
                LureResult.ZONE_CLOSED -> call.respondRefused("That zone is not open yet", "ZONE_CLOSED")
                LureResult.BAD_TYPE -> call.respond(
                    HttpStatusCode.BadRequest,
                    CodedErrorResponse("That type cannot be a lure there", "BAD_TYPE"),
                )
            }
        }

        get("/{id}/whistle") {
            val userId = call.requireUserId(sessions) ?: return@get
            val zone = zones.zone(call.parameters["id"].orEmpty()) ?: return@get call.respondNoZone()
            val species = repository.whistle(userId, zone) ?: return@get call.respondNotOwned()
            call.respond(WhistleResponse(species))
        }
    }
}

private suspend fun ApplicationCall.respondNoZone() =
    respond(HttpStatusCode.NotFound, CodedErrorResponse("There is no such zone", "NO_ZONE"))

private suspend fun ApplicationCall.respondRefused(message: String, code: String) =
    respond(HttpStatusCode.Conflict, CodedErrorResponse(message, code))

private suspend fun ApplicationCall.respondNotOwned() = respondRefused("That upgrade is not yours", "NOT_OWNED")
