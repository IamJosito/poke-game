package dev.pokegame.idle

import dev.pokegame.prices.percentOf
import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.prices.PriceList
import dev.pokegame.prices.PriceRepository
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class MaterialCostResponse(val itemId: String, val quantity: Int)

@Serializable
data class PickaxeResponse(
    val id: String,
    val price: Long,
    val materials: List<MaterialCostResponse>,
    val owned: Boolean,
)

/** The chance of finding a material with the equipped pickaxe. */
@Serializable
data class OddResponse(val itemId: String, val percent: Int, val discovered: Boolean)

@Serializable
data class MineResponse(
    val energy: Int,
    val maxEnergy: Int,
    val energyCost: Int,
    val energyRegen: Int,
    val secondsToNext: Int,
    val refillSeconds: Int,
    val pickaxes: List<PickaxeResponse>,
    val equipped: String,
    val odds: List<OddResponse>,
    val expedition: Board?,
)

@Serializable
data class StartRequest(val layout: String)

@Serializable
data class HitRequest(val cell: Int)

@Serializable
data class EquipRequest(val pickaxe: String)

@Serializable
data class ExpeditionResultResponse(val reason: String, val collected: List<HarvestedResponse>)

@Serializable
data class ExpeditionResponse(val mine: MineResponse, val result: ExpeditionResultResponse?)

private fun MineState.toResponse(prices: PriceList) = MineResponse(
    energy,
    rules.maxEnergy,
    Mine.COST,
    Mine.REGEN,
    secondsToNext,
    rules.regenPeriod.seconds.toInt(),
    Mine.PICKAXES.mapIndexed { index, pickaxe ->
        PickaxeResponse(
            pickaxe.id,
            percentOf(prices.pickaxe(pickaxe), shopPercent),
            pickaxe.materials.map { MaterialCostResponse(it.key, it.value) },
            index <= level,
        )
    },
    Mine.PICKAXES[equipped].id,
    Mine.MATERIALS.zip(Mine.PICKAXES[equipped].odds).map { (id, percent) -> OddResponse(id, percent, id in discovered) },
    expedition,
)

private fun ExpeditionResult.toResponse() = ExpeditionResultResponse(
    reason.name.lowercase(),
    collected.map { HarvestedResponse(it.itemId, it.quantity) },
)

private fun levelOf(pickaxe: String) = Mine.PICKAXES.indexOfFirst { it.id == pickaxe }.takeIf { it >= 0 }

private suspend fun RoutingCall.noExpedition() =
    respond(HttpStatusCode.NotFound, ErrorResponse("There is no expedition"))

private suspend fun RoutingCall.noPickaxe() =
    respond(HttpStatusCode.NotFound, ErrorResponse("That pickaxe does not exist"))

private suspend fun RoutingCall.refuse(status: HttpStatusCode, error: String, code: String) =
    respond(status, CodedErrorResponse(error, code))

/** The mine and its pickaxes, for users only. */
fun Route.mineRoutes(mines: MineRepository, sessions: SessionRepository, prices: PriceRepository) {
    suspend fun MineState.response() = toResponse(prices.current())

    route("/api/idle/mine") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(mines.mine(userId).response())
        }

        // 409 without enough energy or with an expedition already open
        post("/expedition") {
            val userId = call.requireUserId(sessions) ?: return@post
            val name = call.receive<StartRequest>().layout
            val layout = BoardLayout.entries.firstOrNull { it.name.equals(name, ignoreCase = true) }
                ?: return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("layout must be wide or narrow"))
            when (val result = mines.start(userId, layout)) {
                is StartResult.Started -> call.respond(result.mine.response())
                StartResult.NoEnergy -> call.refuse(HttpStatusCode.Conflict, "Not enough energy", "NO_ENERGY")
                StartResult.AlreadyDigging ->
                    call.refuse(HttpStatusCode.Conflict, "There is already an expedition", "ALREADY_DIGGING")
            }
        }

        post("/expedition/hits") {
            val userId = call.requireUserId(sessions) ?: return@post
            when (val result = mines.hit(userId, call.receive<HitRequest>().cell)) {
                is HitResult.Hit ->
                    call.respond(ExpeditionResponse(result.mine.response(), result.result?.toResponse()))
                HitResult.NoExpedition -> call.noExpedition()
                HitResult.OffBoard ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("That cell is not on the board"))
            }
        }

        // Leaving: the energy stays spent and only the unearthed minerals are kept
        delete("/expedition") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val left = mines.leave(userId) ?: return@delete call.noExpedition()
            call.respond(ExpeditionResponse(left.mine.response(), left.result.toResponse()))
        }

        // 402 without the money; 409 without the materials, out of order, already owned or when
        // expectedPrice is no longer the price
        post("/pickaxes/{pickaxe}/buy") {
            val userId = call.requireUserId(sessions) ?: return@post
            val level = levelOf(call.parameters["pickaxe"].orEmpty()) ?: return@post call.noPickaxe()
            val expected = call.request.queryParameters["expectedPrice"]?.let {
                it.toLongOrNull()
                    ?: return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse("expectedPrice is not valid"))
            }
            val list = prices.current()
            when (val result = mines.buy(userId, level, list, expected)) {
                is BuyResult.Bought -> call.respond(result.mine.toResponse(list))
                BuyResult.PriceChanged ->
                    call.refuse(HttpStatusCode.Conflict, "The price has changed", "PRICE_CHANGED")
                BuyResult.NotEnoughMoney ->
                    call.refuse(HttpStatusCode.PaymentRequired, "Not enough pokédollars", "NOT_ENOUGH_MONEY")
                BuyResult.MissingMaterials ->
                    call.refuse(HttpStatusCode.Conflict, "Not enough materials", "MISSING_MATERIALS")
                BuyResult.OutOfOrder ->
                    call.refuse(HttpStatusCode.Conflict, "The pickaxe before it comes first", "OUT_OF_ORDER")
                BuyResult.AlreadyOwned ->
                    call.refuse(HttpStatusCode.Conflict, "That pickaxe is already yours", "ALREADY_OWNED")
            }
        }

        put("/pickaxe") {
            val userId = call.requireUserId(sessions) ?: return@put
            val level = levelOf(call.receive<EquipRequest>().pickaxe) ?: return@put call.noPickaxe()
            val mine = mines.equip(userId, level)
                ?: return@put call.respond(HttpStatusCode.Conflict, ErrorResponse("That pickaxe is not yours"))
            call.respond(mine.response())
        }
    }
}
