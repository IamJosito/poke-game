package dev.pokegame.workshop

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.Limits
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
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
data class CraftResponse(val ballId: String, val crafts: Int, val units: Int, val total: Int)

/** The craft would go past [max] balls; there are [total] of them now. */
@Serializable
data class CraftLimitResponse(val max: Int, val total: Int)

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
        // (or a locked one) and 409 when the balls would not fit
        post("/craft") {
            val userId = call.requireUserId(sessions) ?: return@post
            when (val result = workshops.craft(userId, call.receive<CraftRequest>().grid)) {
                is CraftResult.Crafted ->
                    call.respond(CraftResponse(result.ball, result.crafts, result.units, result.total))
                is CraftResult.Invalid -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(result.reason))
                CraftResult.NoRecipe ->
                    call.respond(HttpStatusCode.UnprocessableEntity, ErrorResponse("nothing can be crafted like that"))
                CraftResult.MissingMaterials ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("there are not that many materials"))
                is CraftResult.ItemLimit ->
                    call.respond(HttpStatusCode.Conflict, CraftLimitResponse(Limits.MAX_ITEMS, result.total))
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
