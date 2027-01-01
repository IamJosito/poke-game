package dev.pokegame.battle

import dev.pokegame.reputation.ReputationConfig
import dev.pokegame.reputation.ReputationTier
import dev.pokegame.reputation.tierMultiplier
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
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

/** [streakBonus] is the percentage of extra money that [streak], the trainers beaten in a row, gives now. */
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
    }
}
