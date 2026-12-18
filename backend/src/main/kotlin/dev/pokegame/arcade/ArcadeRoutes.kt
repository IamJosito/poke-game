package dev.pokegame.arcade

import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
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

/** How many places the ranking shows besides the user's own. */
const val RANKING_SIZE = 20

/** The score of the user who asks, as the server counts it. */
@Serializable
data class ArcadeScoreResponse(val captures: Int, val streak: Int, val bestStreak: Int)

/** An arcade event: the score after it, what it paid and the balance after it. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class ArcadeResultResponse(
    val score: ArcadeScoreResponse,
    val earned: EarningsResponse,
    val wallet: WalletResponse,
    // Only captures give reputation
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationGained: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputation: ReputationResponse? = null,
)

/** The species caught, so the reputation of the capture depends on how rare it is. */
@Serializable
data class ArcadeCaptureRequest(val pokemonId: Int? = null)

/** A trainer in the ranking. It carries no id, so nobody can be told apart beyond their public name. */
@Serializable
data class RankedTrainerResponse(
    val rank: Int,
    val username: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    val captures: Int,
    val bestStreak: Int,
)

/** [me] is the place of the user who asks, also when they are not among the [top]; null with no captures yet. */
@Serializable
data class RankingResponse(val top: List<RankedTrainerResponse>, val me: RankedTrainerResponse?)

/**
 * The arcade ranking. The browser only says that something happened; the server does the
 * counting, so there is no score to send and none to forge.
 */
fun Route.arcadeRoutes(arcade: ArcadeRepository, sessions: SessionRepository) {
    route("/api/arcade") {
        // A Pokémon was caught in the arcade, which pays it at once
        // The optional body says which species it was; without it the capture is paid as a common one
        post("/captures") {
            val userId = call.requireUserId(sessions) ?: return@post
            val pokemonId = runCatching { call.receive<ArcadeCaptureRequest>().pokemonId }.getOrNull()
            val rarity = pokemonId?.let(::rarityOf) ?: Rarity.COMMON
            call.respond(HttpStatusCode.Created, arcade.registerCapture(userId, rarity).toResponse())
        }

        // A Pokémon got away, which ends the streak and the game
        post("/escapes") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(arcade.registerEscape(userId).toResponse())
        }

        // The player left the game, which ends the streak
        post("/finish") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(arcade.finishGame(userId).toResponse())
        }

        get("/ranking") {
            val userId = call.requireUserId(sessions) ?: return@get
            val top = arcade.top(RANKING_SIZE).map { it.toResponse() }
            call.respond(RankingResponse(top, arcade.standing(userId)?.toResponse()))
        }
    }
}

private fun ArcadeScore.toResponse() = ArcadeScoreResponse(captures, streak, bestStreak)

private fun ArcadeResult.toResponse() = ArcadeResultResponse(
    score?.toResponse() ?: ArcadeScoreResponse(0, 0, 0),
    earned.toResponse(),
    balance.toResponse(),
    reputationGained,
    reputation?.toResponse(),
)

private fun RankedTrainer.toResponse() =
    RankedTrainerResponse(rank, username, trainerSprite, cardStyle, captures, bestStreak)
