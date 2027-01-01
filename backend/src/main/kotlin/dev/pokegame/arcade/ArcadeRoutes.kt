package dev.pokegame.arcade

import dev.pokegame.ErrorResponse
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.rarityOf
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** How many places the ranking shows besides the user's own. */
const val RANKING_SIZE = 20

/** The score of the user who asks, as the server counts it. */
@Serializable
data class ArcadeScoreResponse(val captures: Int, val streak: Int, val bestStreak: Int)

/** A capture: the score after it, what it paid, the balance after it and how the game goes. */
@Serializable
data class ArcadeResultResponse(
    val score: ArcadeScoreResponse,
    val earned: EarningsResponse,
    val wallet: WalletResponse,
    val reputationGained: Int,
    val reputation: ReputationResponse,
    val nextReward: Long,
    val personalBest: Int,
    val newRecord: Boolean,
    val reputationBoost: ReputationBoost,
)

/** The minigame a game is played in: circle, memory or reflex. */
@Serializable
data class StartGameRequest(val game: String? = null)

/** A game that has just started. */
@Serializable
data class StartGameResponse(
    val score: ArcadeScoreResponse,
    val nextReward: Long,
    val personalBest: Int,
    val newRecord: Boolean,
)

/** How the game that ended went; [position] is null while the user is not in its ranking. */
@Serializable
data class GameSummaryResponse(
    val score: ArcadeScoreResponse,
    val wallet: WalletResponse,
    val captures: Int,
    val earned: Long,
    val cap: Long,
    val position: Int?,
    val personalBest: Int,
    val newRecord: Boolean,
)

/**
 * The species caught, so the reputation of the capture depends on how rare it is, and the [ball]
 * thrown, whose effect can add to what the capture pays.
 */
@Serializable
data class ArcadeCaptureRequest(val pokemonId: Int? = null, val ball: String? = null)

/** A trainer in the ranking. It carries no id, so nobody can be told apart beyond their public name. */
@Serializable
data class RankedTrainerResponse(
    val position: Int,
    val username: String,
    val trainerSprite: String?,
    val cardStyle: String?,
    val bestStreak: Int,
)

/** [me] is the place of the user who asks, also when they are not among the [entries]; null with no record yet. */
@Serializable
data class RankingResponse(val entries: List<RankedTrainerResponse>, val me: RankedTrainerResponse?)

/**
 * The arcade ranking. The browser only says that something happened; the server does the
 * counting, so there is no score to send and none to forge.
 */
fun Route.arcadeRoutes(arcade: ArcadeRepository, sessions: SessionRepository) {
    route("/api/arcade") {
        // A game starts in one of the minigames, with the streak at zero
        post("/games") {
            val userId = call.requireUserId(sessions) ?: return@post
            val id = runCatching { call.receive<StartGameRequest>().game }.getOrNull()
            val game = ArcadeGame.of(id) ?: return@post call.respondInvalidGame()
            call.respond(arcade.startGame(userId, game).toResponse())
        }

        // A Pokémon was caught in the arcade, which pays it at once
        // The optional body says which species it was; without it the capture is paid as a common one
        post("/captures") {
            val userId = call.requireUserId(sessions) ?: return@post
            val body = runCatching { call.receive<ArcadeCaptureRequest>() }.getOrNull()
            val rarity = body?.pokemonId?.let(::rarityOf) ?: Rarity.COMMON
            call.respond(HttpStatusCode.Created, arcade.registerCapture(userId, rarity, body?.ball).toResponse())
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
            val game = ArcadeGame.of(call.request.queryParameters["game"]) ?: return@get call.respondInvalidGame()
            val entries = arcade.top(game, RANKING_SIZE).map { it.toResponse() }
            call.respond(RankingResponse(entries, arcade.standing(userId, game)?.toResponse()))
        }
    }
}

private suspend fun ApplicationCall.respondInvalidGame() = respond(
    HttpStatusCode.BadRequest,
    ErrorResponse("game must be one of ${ArcadeGame.entries.joinToString { it.id }}"),
)

private fun ArcadeScore.toResponse() = ArcadeScoreResponse(captures, streak, bestStreak)

private fun ArcadeResult.toResponse() = ArcadeResultResponse(
    score.toResponse(),
    earned.toResponse(),
    balance.toResponse(),
    reputationGained,
    reputation.toResponse(),
    game.nextReward,
    game.personalBest,
    game.newRecord,
    boost,
)

private fun ArcadeStart.toResponse() =
    StartGameResponse(score.toResponse(), game.nextReward, game.personalBest, game.newRecord)

private fun GameSummary.toResponse() = GameSummaryResponse(
    score?.toResponse() ?: ArcadeScoreResponse(0, 0, 0),
    balance.toResponse(),
    captures,
    earned,
    cap,
    position,
    personalBest,
    newRecord,
)

private fun RankedTrainer.toResponse() =
    RankedTrainerResponse(rank, username, trainerSprite, cardStyle, bestStreak)
