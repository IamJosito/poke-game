package dev.pokegame.candy

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

@Serializable
data class CandyEvolutionResponse(val copyId: Long, val level: Int, val from: Int, val pokemonId: Int)

/** [battling] are the copies a battle holds, which take none; [evolutions] what is still ahead of each copy */
@Serializable
data class CandyResponse(val quantity: Int, val battling: List<Long>, val evolutions: List<CandyEvolutionResponse>)

@Serializable
data class UseCandyRequest(val copyId: Long, val quantity: Int)

@Serializable
data class CandyStepResponse(
    val fromLevel: Int,
    val level: Int,
    val from: Int,
    val into: Int?,
    val shed: Int?,
    val before: StatBlock,
    val after: StatBlock,
)

/** [steps] are the parts of the way up, one for each evolution and one more for the levels after the last */
@Serializable
data class UsedCandyResponse(val copyId: Long, val pokemonId: Int, val steps: List<CandyStepResponse>, val quantity: Int)

/** The code and the text of each refusal, all of them 409 */
private val CandyRefusal.error: CodedErrorResponse
    get() = when (this) {
        CandyRefusal.WORKING -> CodedErrorResponse("That Pokémon is busy", "COPY_WORKING")
        CandyRefusal.RESERVED -> CodedErrorResponse("That Pokémon waits for a friend", "COPY_RESERVED")
        CandyRefusal.IN_BATTLE -> CodedErrorResponse("That Pokémon is in a battle", "COPY_IN_BATTLE")
        CandyRefusal.MAX_LEVEL -> CodedErrorResponse("That Pokémon is at the last level", "MAX_LEVEL")
        CandyRefusal.TOO_MANY -> CodedErrorResponse("That Pokémon has not that many levels left", "LEVEL_LIMIT")
        CandyRefusal.NOT_ENOUGH -> CodedErrorResponse("There are not that many Rare Candies", "NOT_ENOUGH_CANDIES")
    }

/** The Rare Candies of an account; visitors have none. */
fun Route.candyRoutes(repository: CandyRepository, sessions: SessionRepository) {
    route("/api/candies") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val state = repository.state(userId)
            call.respond(
                CandyResponse(
                    state.quantity,
                    state.battling.sorted(),
                    state.evolutions.map { CandyEvolutionResponse(it.copyId, it.level, it.from, it.pokemonId) },
                ),
            )
        }

        // Each candy is one level: 400 for a quantity that is none, 404 when the copy is not the user's, 409 when refused
        post("/use") {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = call.receive<UseCandyRequest>()
            if (request.quantity !in 1..<MAX_LEVEL) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse("quantity must be between 1 and ${MAX_LEVEL - 1}"))
                return@post
            }
            when (val result = repository.use(userId, request.copyId, request.quantity)) {
                UseCandyResult.NotFound -> call.respond(HttpStatusCode.NotFound, ErrorResponse("There is no such Pokémon"))
                is UseCandyResult.Refused -> call.respond(HttpStatusCode.Conflict, result.why.error)
                is UseCandyResult.Used -> with(result.used) {
                    val parts = steps.map {
                        CandyStepResponse(it.fromLevel, it.level, it.from, it.into, it.shed, it.before, it.after)
                    }
                    call.respond(UsedCandyResponse(copyId, pokemonId, parts, left))
                }
            }
        }
    }
}
