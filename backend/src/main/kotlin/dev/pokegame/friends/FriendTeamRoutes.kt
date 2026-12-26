package dev.pokegame.friends

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.captures.Training
import dev.pokegame.captures.TrainingRequest
import dev.pokegame.captures.trainingError
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/**
 * A Pokémon of a team, both sent and answered: six [points] and four [moves], null for an empty
 * place, as in the training zone. [heldItem] is any item of the catalog, had or not, or none.
 */
@Serializable
data class TeamPokemonBody(
    val pokemonId: Int,
    val nature: String,
    val ability: String,
    val points: List<Int>,
    val moves: List<String?>,
    val shiny: Boolean = false,
    val heldItem: String? = null,
)

@Serializable
data class FriendTeamRequest(val pokemon: List<TeamPokemonBody>)

@Serializable
data class FriendTeamResponse(val id: Long, val pokemon: List<TeamPokemonBody>)

/** [limit] is how many teams anyone can save. */
@Serializable
data class FriendTeamsResponse(val teams: List<FriendTeamResponse>, val limit: Int)

private const val MOVE_PLACES = 4

/** The teams the user logged in has saved for the even battles; nobody else's are ever seen. */
fun Route.friendTeamRoutes(teams: FriendTeamRepository, sessions: SessionRepository) {
    route("/api/friends/teams") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(FriendTeamsResponse(teams.teams(userId).map { it.toResponse() }, MAX_FRIEND_TEAMS))
        }

        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val pokemon = call.receiveTeam() ?: return@post
            val team = teams.create(userId, pokemon)
            if (team != null) {
                call.respond(HttpStatusCode.Created, team.toResponse())
            } else {
                call.respond(
                    HttpStatusCode.Conflict,
                    CodedErrorResponse("you have $MAX_FRIEND_TEAMS teams already", "TEAM_LIMIT"),
                )
            }
        }

        put("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val pokemon = call.receiveTeam() ?: return@put
            val team = call.teamId()?.let { teams.replace(userId, it, pokemon) } ?: return@put call.respondNoTeam()
            call.respond(team.toResponse())
        }

        delete("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val deleted = call.teamId()?.let { teams.delete(userId, it) } ?: false
            if (!deleted) return@delete call.respondNoTeam()
            call.respond(HttpStatusCode.NoContent)
        }
    }
}

private fun ApplicationCall.teamId(): Long? = parameters["id"]?.toLongOrNull()

private suspend fun ApplicationCall.respondNoTeam() =
    respond(HttpStatusCode.NotFound, ErrorResponse("team not found"))

/** The Pokémon of the body, or null after answering 400. */
private suspend fun ApplicationCall.receiveTeam(): List<TeamPokemon>? {
    val pokemon = receive<FriendTeamRequest>().pokemon
    val error = when {
        pokemon.size != FRIEND_TEAM_SIZE ->
            CodedErrorResponse("a team has $FRIEND_TEAM_SIZE Pokémon", "INVALID_TEAM")
        pokemon.distinctBy { it.pokemonId }.size != pokemon.size ->
            CodedErrorResponse("a team cannot repeat a species", "REPEATED_POKEMON")
        pokemon.mapNotNull { it.heldItem }.run { distinct().size != size } ->
            CodedErrorResponse("a team cannot repeat an item", "REPEATED_ITEM")
        else -> pokemon.firstNotNullOfOrNull { it.error() }
    }
    if (error != null) {
        respond(HttpStatusCode.BadRequest, error)
        return null
    }
    return pokemon.map { it.toTeamPokemon() }
}

/** Why it cannot be in a team, or null. Its level holds back no move the species learns. */
private fun TeamPokemonBody.error(): CodedErrorResponse? {
    if (!Pokedex.has(pokemonId)) {
        return CodedErrorResponse("pokemonId must be from 1 to ${Pokedex.species.size}", "INVALID_TEAM")
    }
    val species = Pokedex.species(pokemonId)
    trainingError(TrainingRequest(points, moves, nature, ability))?.let {
        return CodedErrorResponse(it, "INVALID_TEAM")
    }
    val learnable = Pokedex.learnableMoves(pokemonId, MAX_LEVEL)
    return when {
        moves.any { it != null && it !in learnable } ->
            CodedErrorResponse("a move is not one ${species.name} learns", "INVALID_MOVE")
        species.abilities.none { it.id == ability } ->
            CodedErrorResponse("that ability is not one of ${species.name}", "INVALID_ABILITY")
        heldItem != null && !isEvenItem(heldItem) ->
            CodedErrorResponse("that item cannot be held in an even battle", "INVALID_ITEM")
        else -> null
    }
}

private fun TeamPokemonBody.toTeamPokemon() = TeamPokemon(
    pokemonId,
    shiny,
    Training(
        StatBlock(points[0], points[1], points[2], points[3], points[4], points[5]),
        moves.filterNotNull(),
        nature,
        ability,
    ),
    heldItem,
)

private fun FriendTeam.toResponse() = FriendTeamResponse(
    id,
    pokemon.map { (pokemonId, shiny, training, heldItem) ->
        val points = training.points
        TeamPokemonBody(
            pokemonId,
            training.nature,
            training.ability,
            listOf(
                points.hp,
                points.attack,
                points.defense,
                points.specialAttack,
                points.specialDefense,
                points.speed,
            ),
            List(MOVE_PLACES) { training.moves.getOrNull(it) },
            shiny,
            heldItem,
        )
    },
)
