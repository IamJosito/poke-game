package dev.pokegame.reputation

import dev.pokegame.ErrorResponse
import dev.pokegame.items.REPEATED_RARE_PAY
import dev.pokegame.prices.PriceRepository
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

/** Where the user stands: [points] inside [level], [next] needed to pass it. */
@Serializable
data class ReputationResponse(val level: Int, val points: Int, val next: Int)

fun ReputationState.toResponse() = ReputationResponse(level, points, next)

/** The fewest free slots the Boxes need for the Pokémon of the last level */
private const val SLOTS_FOR_POKEMON = 5

/**
 * The rare item to choose at a level; [state] is `locked`, `claimable` or `claimed`. Only a claimable
 * one has [options], fewer than three when the user has almost every rare item. With none left it
 * has the [money] it pays instead.
 */
@Serializable
data class RareChoiceResponse(val state: String, val options: List<String> = emptyList(), val money: Long? = null)

/** One level of the pass; [state] is `locked`, `claimable` or `claimed`, without counting [choice]. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class RewardResponse(
    val level: Int,
    val milestone: Boolean,
    val state: String,
    val items: List<RewardItem>,
    val money: Long,
    val shinyTokens: Int,
    val pokemon: List<RewardPokemon>,
    // Only the levels with a rare item have it
    @EncodeDefault(EncodeDefault.Mode.NEVER) val choice: RareChoiceResponse? = null,
)

@Serializable
data class RewardsResponse(val level: Int, val pending: Int, val boxesFull: Boolean, val rewards: List<RewardResponse>)

@Serializable
data class ClaimedRewardResponse(val reward: RewardResponse, val pending: Int, val wallet: WalletResponse)

/** The rare item chosen; none when the user has them all, which pays money. */
@Serializable
data class ChooseRareRequest(val itemId: String? = null)

/** The item given, or null when there was none to give, and the [money] paid instead. */
@Serializable
data class ChosenRareResponse(
    val itemId: String?,
    val money: Long?,
    val reward: RewardResponse,
    val pending: Int,
    val wallet: WalletResponse,
)

private fun RewardLevel.toResponse(progress: RewardProgress): RewardResponse {
    val state = when {
        level in progress.claimed -> "claimed"
        level <= progress.level -> "claimable"
        else -> "locked"
    }
    val choice = if (level in ReputationConfig.RARE_CHOICE_LEVELS) progress.choices[level].toResponse() else null
    return total.let {
        RewardResponse(level, milestone != null, state, it.items, it.money, it.shinyTokens, it.pokemon, choice)
    }
}

private fun RareChoice?.toResponse() = when {
    this == null -> RareChoiceResponse("locked")
    settled -> RareChoiceResponse("claimed")
    else -> RareChoiceResponse("claimable", options, REPEATED_RARE_PAY.takeIf { options.isEmpty() })
}

/** The reputation of an account and the rewards of its levels; visitors have none. */
fun Route.reputationRoutes(
    reputation: ReputationRepository,
    rewards: ReputationRewardRepository,
    table: RewardTable,
    sessions: SessionRepository,
    prices: PriceRepository,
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
            val levels = table.levels.map { it.toResponse(progress) }
            val boxesFull = progress.freeSlots < SLOTS_FOR_POKEMON
            call.respond(RewardsResponse(progress.level, progress.pending, boxesFull, levels))
        }

        post("/rewards/{level}/claim") {
            val userId = call.requireUserId(sessions) ?: return@post
            val reward = call.parameters["level"]?.toIntOrNull()?.let { table.level(it) }
                ?: return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("reward not found"))
            when (val result = rewards.claim(userId, reward)) {
                is ClaimRewardResult.Claimed -> call.respond(
                    ClaimedRewardResponse(
                        reward.toResponse(result.progress),
                        result.progress.pending,
                        result.balance.toResponse(),
                    ),
                )
                ClaimRewardResult.NotReached ->
                    call.respond(HttpStatusCode.Forbidden, ErrorResponse("level not reached"))
                ClaimRewardResult.AlreadyClaimed ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("reward already claimed"))
                ClaimRewardResult.BoxesFull ->
                    call.respond(HttpStatusCode.UnprocessableEntity, ErrorResponse("boxes full"))
            }
        }

        // 400 for an item that is not one of the options, which may have changed since they were asked for
        post("/rewards/{level}/choice") {
            val userId = call.requireUserId(sessions) ?: return@post
            val reward = call.parameters["level"]?.toIntOrNull()
                ?.takeIf { it in ReputationConfig.RARE_CHOICE_LEVELS }
                ?.let { table.level(it) }
                ?: return@post call.respond(HttpStatusCode.NotFound, ErrorResponse("reward not found"))
            val itemId = call.receive<ChooseRareRequest>().itemId
            when (val result = rewards.choose(userId, reward.level, itemId, prices.current())) {
                is ChooseRareResult.Chosen -> call.respond(
                    ChosenRareResponse(
                        result.rare.itemId,
                        result.rare.money,
                        reward.toResponse(result.progress),
                        result.progress.pending,
                        result.balance.toResponse(),
                    ),
                )
                ChooseRareResult.NotAnOption ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("not one of the options"))
                ChooseRareResult.NotReached ->
                    call.respond(HttpStatusCode.Forbidden, ErrorResponse("level not reached"))
                ChooseRareResult.AlreadyChosen ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("rare item already chosen"))
            }
        }
    }
}
