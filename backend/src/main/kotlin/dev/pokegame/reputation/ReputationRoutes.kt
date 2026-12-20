package dev.pokegame.reputation

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** Where the user stands: [points] inside [level], [next] needed to pass it. */
@Serializable
data class ReputationResponse(val level: Int, val points: Int, val next: Int)

fun ReputationState.toResponse() = ReputationResponse(level, points, next)

/** The fewest free slots the Boxes need for the Pokémon of the last level */
private const val SLOTS_FOR_POKEMON = 5

/** One level of the pass; [state] is `locked`, `claimable` or `claimed`. */
@Serializable
data class RewardResponse(
    val level: Int,
    val milestone: Boolean,
    val state: String,
    val items: List<RewardItem>,
    val money: Long,
    val shinyTokens: Int,
    val pokemon: List<RewardPokemon>,
)

@Serializable
data class RewardsResponse(val level: Int, val pending: Int, val boxesFull: Boolean, val rewards: List<RewardResponse>)

@Serializable
data class ClaimedRewardResponse(val reward: RewardResponse, val pending: Int, val wallet: WalletResponse)

private fun RewardLevel.toResponse(state: String) = total.let {
    RewardResponse(level, milestone != null, state, it.items, it.money, it.shinyTokens, it.pokemon)
}

/** The reputation of an account and the rewards of its levels; visitors have none. */
fun Route.reputationRoutes(
    reputation: ReputationRepository,
    rewards: ReputationRewardRepository,
    table: RewardTable,
    sessions: SessionRepository,
) {
    route("/api/reputation") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(reputation.reputation(userId).toResponse())
        }

        // The story streak is lost: a Pokémon got away or the player left the minigame
        post("/streak/reset") {
            val userId = call.requireUserId(sessions) ?: return@post
            reputation.resetStreak(userId)
            call.respond(HttpStatusCode.NoContent)
        }

        get("/rewards") {
            val userId = call.requireUserId(sessions) ?: return@get
            val progress = rewards.progress(userId)
            val levels = table.levels.map {
                val state = when {
                    it.level in progress.claimed -> "claimed"
                    it.level <= progress.level -> "claimable"
                    else -> "locked"
                }
                it.toResponse(state)
            }
            val boxesFull = progress.freeSlots < SLOTS_FOR_POKEMON
            call.respond(RewardsResponse(progress.level, progress.pending, boxesFull, levels))
        }

        post("/rewards/{level}/claim") {
            val userId = call.requireUserId(sessions) ?: return@post
            val reward = call.parameters["level"]?.toIntOrNull()?.let { table.level(it) }
                ?: return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("reward not found"))
            when (val result = rewards.claim(userId, reward)) {
                is ClaimRewardResult.Claimed -> call.respond(
                    ClaimedRewardResponse(reward.toResponse("claimed"), result.pending, result.balance.toResponse()),
                )
                ClaimRewardResult.NotReached ->
                    call.respond(HttpStatusCode.Forbidden, ErrorResponse("level not reached"))
                ClaimRewardResult.AlreadyClaimed ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("reward already claimed"))
                ClaimRewardResult.BoxesFull ->
                    call.respond(HttpStatusCode.UnprocessableEntity, ErrorResponse("boxes full"))
            }
        }
    }
}
