package dev.pokegame.captures

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.battle.EVERSTONE
import dev.pokegame.battle.copiesInBattle
import dev.pokegame.friends.evolveByTrade
import dev.pokegame.friends.tradeEvolutionsOf
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.shinyshop.hasShinyUpgrade
import io.ktor.http.HttpStatusCode
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.route
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** The upgrade of the shiny token shop that evolves without a trade */
const val LINK_CABLE_UPGRADE = "link-cable"

sealed interface LinkCableResult {
    data class Evolved(val copy: PokemonCopy, val evolvedFrom: Int) : LinkCableResult

    data object NotOwned : LinkCableResult

    data object NotFound : LinkCableResult

    /** It does not evolve by trade, or it holds an Everstone */
    data object CannotEvolve : LinkCableResult

    /** It works on the farm, is at the daycare, waits for a friend or is in a battle */
    data object Busy : LinkCableResult
}

/**
 * The evolutions of a trade, without the friend: the same ones and done the same way, so it counts for the Pokédex as
 * they do. The copy stays with its owner, with what it holds, so an Everstone keeps it as it is.
 */
class LinkCableRepository(private val database: Database) {
    /** What that copy would evolve into right now, or nothing. */
    suspend fun options(userId: Long, copyId: Long): List<Int> = query {
        val copy = usable(userId, copyId)
        if (copy is Usable.Yes) tradeEvolutionsOf(copy.copy.pokemonId) else emptyList()
    }

    suspend fun evolve(userId: Long, copyId: Long): LinkCableResult = query {
        lockCopies(userId)
        when (val usable = usable(userId, copyId)) {
            is Usable.No -> usable.reason
            is Usable.Yes -> {
                evolveByTrade(usable.copy)
                LinkCableResult.Evolved(copiesWithIds(userId, listOf(copyId)).single(), usable.copy.pokemonId)
            }
        }
    }

    private sealed interface Usable {
        data class Yes(val copy: PokemonCopy) : Usable

        data class No(val reason: LinkCableResult) : Usable
    }

    private fun usable(userId: Long, copyId: Long): Usable {
        if (!hasShinyUpgrade(userId, LINK_CABLE_UPGRADE)) return Usable.No(LinkCableResult.NotOwned)
        val copy = copiesWithIds(userId, listOf(copyId)).singleOrNull() ?: return Usable.No(LinkCableResult.NotFound)
        return when {
            tradeEvolutionsOf(copy.pokemonId).isEmpty() || copy.heldItem == EVERSTONE ->
                Usable.No(LinkCableResult.CannotEvolve)
            copy.working || copy.reserved || copyId in copiesInBattle(userId) -> Usable.No(LinkCableResult.Busy)
            else -> Usable.Yes(copy)
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

/** The species a copy can evolve into with the Link Cable; empty when it cannot now. */
@Serializable
data class LinkEvolutionResponse(val into: List<Int>)

/** The copy after evolving and the species it was. */
@Serializable
data class LinkEvolvedResponse(val copy: CopyResponse, val evolvedFrom: Int)

fun Route.linkCableRoutes(linkCable: LinkCableRepository, sessions: SessionRepository) {
    route("/api/captures/copies/{copyId}/link-evolution") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            val copyId = call.parameters["copyId"]?.toLongOrNull() ?: 0
            call.respond(LinkEvolutionResponse(linkCable.options(userId, copyId)))
        }
        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val copyId = call.parameters["copyId"]?.toLongOrNull() ?: 0
            when (val result = linkCable.evolve(userId, copyId)) {
                is LinkCableResult.Evolved ->
                    call.respond(LinkEvolvedResponse(result.copy.toResponse(), result.evolvedFrom))
                LinkCableResult.NotOwned -> call.respond(
                    HttpStatusCode.Forbidden,
                    CodedErrorResponse("the Link Cable is not unlocked", "NOT_OWNED"),
                )
                LinkCableResult.NotFound ->
                    call.respond(HttpStatusCode.NotFound, ErrorResponse("That copy does not exist"))
                LinkCableResult.CannotEvolve -> call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("That Pokémon cannot evolve like this", "CANNOT_EVOLVE"),
                )
                LinkCableResult.Busy -> call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("That Pokémon is busy or in a battle", "BUSY"),
                )
            }
        }
    }
}
