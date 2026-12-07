package dev.pokegame.arcade

import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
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

/** A game that ended: the score, what the game paid and the balance after it. */
@Serializable
data class FinishedGameResponse(val score: ArcadeScoreResponse, val earned: EarningsResponse, val wallet: WalletResponse)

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
        // A Pokémon was caught in the arcade
        post("/captures") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(HttpStatusCode.Created, arcade.registerCapture(userId).toResponse())
        }

        // A Pokémon got away, which ends the streak and the game, and pays the game
        post("/escapes") {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(arcade.registerEscape(userId).toResponse())
        }

        // The player left the game, which pays it; the streak goes on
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

private fun FinishedGame.toResponse() = FinishedGameResponse(
    score?.toResponse() ?: ArcadeScoreResponse(0, 0, 0),
    earned.toResponse(),
    balance.toResponse(),
)

private fun RankedTrainer.toResponse() =
    RankedTrainerResponse(rank, username, trainerSprite, cardStyle, captures, bestStreak)
