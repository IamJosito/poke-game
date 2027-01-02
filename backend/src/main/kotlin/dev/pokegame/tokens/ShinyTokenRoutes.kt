package dev.pokegame.tokens

import dev.pokegame.gyms.GymLeagues
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import java.time.Clock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

@Serializable
data class WeeklyMissionResponse(val id: String, val progress: Int, val goal: Int, val tokens: Int)

/** The missions of this week. The tokens of the user are told by the wallet, which is already paid by then */
@Serializable
data class ShinyTokensResponse(val missions: List<WeeklyMissionResponse>)

class ShinyTokenRepository(private val database: Database, private val gyms: GymLeagues, private val clock: Clock) {
    suspend fun standing(userId: Long): ShinyTokensResponse = withContext(Dispatchers.IO) {
        transaction(database) {
            settleTokens(userId, gyms, clock.instant())
            val missions = missionProgress(userId, tokenWeek(clock.instant()))
                .map { (mission, done) -> WeeklyMissionResponse(mission.id, done, mission.goal, TOKENS_PER_WEEKLY) }
            ShinyTokensResponse(missions)
        }
    }
}

fun Route.shinyTokenRoutes(tokens: ShinyTokenRepository, sessions: SessionRepository) {
    route("/api/shiny-tokens") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(tokens.standing(userId))
        }
    }
}
