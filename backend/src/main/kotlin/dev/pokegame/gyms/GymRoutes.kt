package dev.pokegame.gyms

import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import kotlinx.serialization.Serializable

/** The item to hold a first win gives; [money] is what was paid for it instead as the user already had one */
@Serializable
data class GymItemResponse(val id: String, val money: Long? = null)

/** What beating a leader pays, apart from the experience */
@Serializable
data class GymRewardResponse(val money: Int, val reputation: Int, val item: GymItemResponse?)

fun GymReward.toResponse(paid: Long? = null) =
    GymRewardResponse(money, reputation, itemId?.let { GymItemResponse(it, paid) })

/** A leader for the list: who is in their team is only seen by fighting it. */
@Serializable
data class LeaderResponse(
    val id: String,
    val type: String,
    val region: String,
    val minLevel: Int,
    val maxLevel: Int,
    val requiredLevel: Int,
    val teamSize: Int,
    val beaten: Boolean,
    val firstReward: GymRewardResponse,
    val repeatReward: GymRewardResponse,
)

/** The leaders of a [medal], from the weakest to the strongest; it is [won] by beating any of them */
@Serializable
data class TierResponse(val medal: Int, val open: Boolean, val won: Boolean, val leaders: List<LeaderResponse>)

/** A league: the [medals] won and all of its leaders */
@Serializable
data class LeagueResponse(val medals: List<Int>, val tiers: List<TierResponse>)

@Serializable
data class GymsResponse(val normal: LeagueResponse)

private fun Gyms.league(beaten: Set<String>): LeagueResponse {
    val medals = medals(beaten)
    return LeagueResponse(
        medals.sorted(),
        (1..MEDALS).map { medal ->
            TierResponse(
                medal,
                open = Gyms.isOpen(medal, medals),
                won = medal in medals,
                leadersOf(medal).map {
                    LeaderResponse(
                        it.id,
                        it.type,
                        it.region,
                        it.minLevel,
                        it.maxLevel,
                        it.requiredLevel,
                        it.team.size,
                        beaten = it.id in beaten,
                        reward(it, firstWin = true).toResponse(),
                        reward(it, firstWin = false).toResponse(),
                    )
                },
            )
        },
    )
}

/** The gym leaders for an account; visitors do not fight. */
fun Route.gymRoutes(repository: GymRepository, gyms: Gyms, sessions: SessionRepository) {
    get("/api/gyms") {
        val userId = call.requireUserId(sessions) ?: return@get
        call.respond(GymsResponse(gyms.league(repository.beaten(userId, GymDifficulty.NORMAL))))
    }
}
