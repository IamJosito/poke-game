package dev.pokegame.gift

import dev.pokegame.CodedErrorResponse
import dev.pokegame.items.ItemRarity
import dev.pokegame.prices.PriceRepository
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

/** [day] is the one in Spain; the next gift comes in [secondsToNext], whatever the clock of the device says. */
@Serializable
data class DailyGiftResponse(val available: Boolean, val day: String, val secondsToNext: Long)

/** The item of the gift; [money] is what was paid as the user already had it, or null. */
@Serializable
data class ClaimedGiftResponse(
    val itemId: String,
    val rarity: ItemRarity,
    val money: Long?,
    val wallet: WalletResponse,
)

/** A free item a day; visitors have none. */
fun Route.dailyGiftRoutes(repository: DailyGiftRepository, sessions: SessionRepository, prices: PriceRepository) {
    route("/api/daily-gift") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val status = repository.status(userId)
            call.respond(DailyGiftResponse(status.available, status.day, status.secondsToNext))
        }

        post("/claim") {
            val userId = call.requireUserId(sessions) ?: return@post
            val opened = repository.claim(userId, prices.current())
            if (opened == null) {
                call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("You have already opened today's gift", "GIFT_CLAIMED"),
                )
                return@post
            }
            call.respond(
                ClaimedGiftResponse(
                    opened.gain.itemId,
                    opened.rarity,
                    opened.gain.money,
                    opened.wallet.toResponse(),
                ),
            )
        }
    }
}
