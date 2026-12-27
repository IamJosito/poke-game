package dev.pokegame.wallet

import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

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
    val effectBonus: Long = 0,
)

fun Money.toResponse() = WalletResponse(pokedollars, shinyTokens)

fun Earnings.toResponse() =
    EarningsResponse(total.pokedollars, total.shinyTokens, firstCaptureBonus, rarity?.name?.lowercase(), arcade, berryBonus, effectBonus)

/**
 * The wallet of each user; a visitor has none. The browser only says what happened; every amount
 * comes from [RewardConfig].
 */
fun Route.walletRoutes(wallets: WalletRepository, sessions: SessionRepository) {
    route("/api/wallet") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(wallets.balance(userId).toResponse())
        }
    }
}
