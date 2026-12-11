package dev.pokegame.wallet

import dev.pokegame.ErrorResponse
import dev.pokegame.captures.MAX_POKEMON_ID
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.shop.Berries
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable
import java.time.Clock

/** The balance of a wallet. */
@Serializable
data class WalletResponse(val pokedollars: Long, val shinyTokens: Int)

/**
 * What one event paid; [firstCaptureBonus] and [berryBonus] are already in [pokedollars]. [rarity]
 * is the one a capture was paid for, in lower case, and null for anything else; [arcade] marks an
 * arcade capture.
 */
@Serializable
data class EarningsResponse(
    val pokedollars: Long,
    val shinyTokens: Int,
    val firstCaptureBonus: Long,
    val rarity: String? = null,
    val arcade: Boolean = false,
    val berryBonus: Long = 0,
)

/** The wallet a visitor earned money in, as the token this server signed. */
@Serializable
data class ImportWalletRequest(val token: String)

/** What was added to the account and how much it has now. */
@Serializable
data class RewardResponse(val earned: EarningsResponse, val wallet: WalletResponse)

/** A visitor caught a Pokémon in the story mode. [token] is their wallet so far, if they have one. */
@Serializable
data class GuestCaptureRequest(val pokemonId: Int, val shiny: Boolean = false, val token: String? = null)

/** A visitor caught a Pokémon in the arcade: the [captures] of the game so far, this one included. */
@Serializable
data class GuestArcadeRequest(val captures: Int, val token: String? = null)

/** The visitor's wallet after the reward, and the new token to keep it in their browser. */
@Serializable
data class GuestRewardResponse(val earned: EarningsResponse, val wallet: WalletResponse, val token: String)

/** The most captures a visitor's arcade game counts: far beyond the last one that pays. */
const val MAX_GUEST_ARCADE_CAPTURES = 1000

fun Money.toResponse() = WalletResponse(pokedollars, shinyTokens)

fun Earnings.toResponse() =
    EarningsResponse(total.pokedollars, total.shinyTokens, firstCaptureBonus, rarity?.name?.lowercase(), arcade, berryBonus)

/**
 * The wallet of each user and of visitors without an account. The browser only says what happened;
 * every amount comes from [RewardConfig].
 */
fun Route.walletRoutes(
    wallets: WalletRepository,
    sessions: SessionRepository,
    signer: GuestWalletSigner,
    clock: Clock = Clock.systemUTC(),
) {
    route("/api/wallet") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(wallets.balance(userId).toResponse())
        }

        // Adds the money a visitor earned before logging in or signing up; each wallet only once (409)
        post("/import") {
            val userId = call.requireUserId(sessions) ?: return@post
            val wallet = signer.read(call.receive<ImportWalletRequest>().token)
            if (wallet == null) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(INVALID_TOKEN))
                return@post
            }

            when (val result = wallets.claimGuestWallet(userId, wallet)) {
                is ClaimResult.Claimed -> call.respond(RewardResponse(result.earned.toResponse(), result.balance.toResponse()))
                ClaimResult.AlreadyClaimed ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("That wallet was already added to an account"))
            }
        }
    }

    // Visitors have no account to keep money in: the server works out the reward and signs the result
    route("/api/guest-wallet") {
        post("/captures") {
            val request = call.receive<GuestCaptureRequest>()
            if (request.pokemonId !in 1..MAX_POKEMON_ID) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("pokemonId must be between 1 and $MAX_POKEMON_ID"))
                return@post
            }
            val wallet = readOrStart(request.token, signer) ?: return@post call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(INVALID_TOKEN),
            )

            val first = request.pokemonId !in wallet.bonusSpecies
            val berry = Berries.working(wallet.activeBerry, clock.instant())
            val earned = Rewards.storyCapture(request.pokemonId, request.shiny, first, berry)
            val next = wallet.copy(money = wallet.money.plusCapped(earned.total), bonusSpecies = wallet.bonusSpecies + request.pokemonId)
            call.respond(GuestRewardResponse(earned.toResponse(), next.money.toResponse(), signer.sign(next)))
        }

        post("/arcade") {
            val request = call.receive<GuestArcadeRequest>()
            if (request.captures !in 1..MAX_GUEST_ARCADE_CAPTURES) {
                call.respond(
                    HttpStatusCode.BadRequest,
                    ErrorResponse("captures must be between 1 and $MAX_GUEST_ARCADE_CAPTURES"),
                )
                return@post
            }
            val wallet = readOrStart(request.token, signer) ?: return@post call.respond(
                HttpStatusCode.BadRequest,
                ErrorResponse(INVALID_TOKEN),
            )

            val earned = Rewards.arcadeCapture(request.captures)
            val next = wallet.copy(money = wallet.money.plusCapped(earned.total))
            call.respond(GuestRewardResponse(earned.toResponse(), next.money.toResponse(), signer.sign(next)))
        }
    }
}

private const val INVALID_TOKEN = "token is not a wallet signed by this server"

/** A new wallet without a token; null when the token is not valid. */
private fun readOrStart(token: String?, signer: GuestWalletSigner): GuestWallet? =
    if (token == null) GuestWallet.empty() else signer.read(token)
