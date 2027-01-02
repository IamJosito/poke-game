package dev.pokegame.workshop

import kotlinx.serialization.EncodeDefault
import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class WorkshopItemResponse(val itemId: String, val quantity: Int)

@Serializable
data class WorkshopResponse(
    val materials: List<WorkshopItemResponse>,
    val recipeItems: List<WorkshopItemResponse>,
    val unlockedRecipes: List<String>,
)

@Serializable
data class CraftRequest(val grid: List<GridSlot?>)

@Serializable
data class CraftResponse(
    val ballId: String,
    val crafts: Int,
    val units: Int,
    val total: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val free: Int = 0,
)

/** The craft would go past [max] of what is crafted; there are [total] of them now. */
@Serializable
data class CraftLimitResponse(val max: Int, val total: Int)

/** A ball and the effect it throws with; the body of the change and the rows of the list. */
@Serializable
data class BallThrowBody(val ballType: String, val effectId: String)

@Serializable
data class UnlockedRecipesResponse(val unlockedRecipes: List<String>)

/** The items of [ids] the user has some of, in that order. */
private fun WorkshopHoldings.section(ids: List<String>) =
    ids.mapNotNull { id -> items[id]?.takeIf { it > 0 }?.let { WorkshopItemResponse(id, it) } }

/** The Workshop, for users only. */
fun Route.workshopRoutes(workshops: WorkshopRepository, sessions: SessionRepository) {
    route("/api/workshop") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val holdings = workshops.holdings(userId)
            call.respond(
                WorkshopResponse(
                    holdings.section(WorkshopCatalog.MATERIALS),
                    holdings.section(WorkshopCatalog.RECIPE_ITEMS),
                    holdings.unlockedRecipes,
                ),
            )
        }

        // 400 for a table that makes no sense or more materials than there are, 422 for no recipe
        // (or a locked one) and 409 when what is crafted would not fit. `ballId` is what was crafted, also when it
        // is not a ball
        post("/craft") {
            val userId = call.requireUserId(sessions) ?: return@post
            when (val result = workshops.craft(userId, call.receive<CraftRequest>().grid)) {
                is CraftResult.Crafted ->
                    call.respond(
                        CraftResponse(result.item, result.crafts, result.units, result.total, result.free),
                    )
                is CraftResult.Invalid -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(result.reason))
                CraftResult.NoRecipe ->
                    call.respond(HttpStatusCode.UnprocessableEntity, ErrorResponse("nothing can be crafted like that"))
                CraftResult.MissingMaterials ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("there are not that many materials"))
                is CraftResult.ItemLimit ->
                    call.respond(HttpStatusCode.Conflict, CraftLimitResponse(result.max, result.total))
            }
        }

        // The effect of each ball with an unlocked recipe
        get("/throws") {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(workshops.throws(userId).map { BallThrowBody(it.ballType, it.effectId) })
        }

        // Puts an effect on a ball: 404 when either does not exist, 409 when the effect is not the
        // user's or the recipe of the ball is locked
        put("/throws") {
            val userId = call.requireUserId(sessions) ?: return@put
            val body = call.receive<BallThrowBody>()
            when (val result = workshops.equip(userId, body.ballType, body.effectId)) {
                is EquipResult.Equipped ->
                    call.respond(BallThrowBody(result.throwOf.ballType, result.throwOf.effectId))
                EquipResult.NotFound ->
                    call.respond(HttpStatusCode.NotFound, ErrorResponse("there is no such ball or effect"))
                EquipResult.NotOwned ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("that effect is not yours"))
                EquipResult.RecipeLocked ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("the recipe of that ball is locked"))
            }
        }

        // Spends a recipe item: 409 when it was already unlocked, 404 without the item
        post("/recipes/{ballId}/unlock") {
            val userId = call.requireUserId(sessions) ?: return@post
            val ball = call.parameters["ballId"].orEmpty()
            when (val result = workshops.unlock(userId, ball)) {
                is UnlockResult.Unlocked -> call.respond(UnlockedRecipesResponse(result.unlockedRecipes))
                UnlockResult.AlreadyUnlocked ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("that recipe is already unlocked"))
                UnlockResult.NoRecipeItem ->
                    call.respond(HttpStatusCode.NotFound, ErrorResponse("there is no item of that recipe"))
            }
        }
    }
}
