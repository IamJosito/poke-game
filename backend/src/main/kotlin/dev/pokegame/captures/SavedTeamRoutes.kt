package dev.pokegame.captures

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.shinyshop.ShinyCatalog
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingContext
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.patch
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.Serializable

/** The name of a saved team; a new one needs it and saving over another keeps its own without it. */
@Serializable
data class SavedTeamRequest(val name: String? = null)

@Serializable
data class SavedMemberResponse(
    val copyId: Long,
    val pokemonId: Int,
    val shiny: Boolean,
    val nickname: String?,
    /** `available`, `gone`, `working`, `daycare` or `reserved` */
    val state: String,
)

@Serializable
data class SavedTeamResponse(val slot: Int, val name: String, val inUse: Boolean, val members: List<SavedMemberResponse>)

/** The saved teams there are, and how many fit. */
@Serializable
data class SavedTeamsResponse(val slots: Int, val teams: List<SavedTeamResponse>)

/** Only for logged in users with the saved teams upgrade of the shiny token shop. */
fun Route.savedTeamRoutes(savedTeams: SavedTeamRepository, catalog: ShinyCatalog, sessions: SessionRepository) {
    val slots by lazy { catalog[SAVED_TEAMS_UPGRADE].effect.getValue("teams").toInt() }

    suspend fun RoutingContext.answer(result: SavedTeamResult) = when (result) {
        is SavedTeamResult.Done -> call.respond(SavedTeamsResponse(slots, result.teams.map { it.toResponse() }))
        SavedTeamResult.NotOwned -> call.refuse(HttpStatusCode.Forbidden, "saved teams are not unlocked", "NOT_OWNED")
        SavedTeamResult.NotFound -> call.respond(HttpStatusCode.NotFound, ErrorResponse("That team does not exist"))
        SavedTeamResult.NoTeam -> call.refuse(HttpStatusCode.Conflict, "there is no team to save", "NO_TEAM")
        SavedTeamResult.NameMissing -> call.respond(HttpStatusCode.BadRequest, ErrorResponse(BAD_NAME))
        SavedTeamResult.NoneAvailable ->
            call.refuse(HttpStatusCode.Conflict, "none of its Pokémon is available", "NONE_AVAILABLE")
        is SavedTeamResult.Refused -> when (result.reason) {
            TeamResult.NO_ROOM -> call.refuse(HttpStatusCode.Conflict, "the Boxes are full", "BOXES_FULL")
            TeamResult.ITEM_REPEATED ->
                call.refuse(HttpStatusCode.Conflict, "two of them hold the same item", "ITEM_REPEATED")
            // Only available copies are asked for, and nothing changes while the user is held
            else -> error("unexpected ${result.reason}")
        }
    }

    route("/api/captures/saved-teams") {
        get {
            val userId = call.requireUserId(sessions) ?: return@get
            answer(savedTeams.list(userId))
        }
        put("/{slot}") {
            val userId = call.requireUserId(sessions) ?: return@put
            val slot = slotOf(slots) ?: return@put
            val sent = call.receive<SavedTeamRequest>().name?.trim()
            if (sent != null && !isValidName(sent)) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(BAD_NAME))
                return@put
            }
            answer(savedTeams.save(userId, slot, sent))
        }
        patch("/{slot}") {
            val userId = call.requireUserId(sessions) ?: return@patch
            val slot = slotOf(slots) ?: return@patch
            val name = call.receive<SavedTeamRequest>().name?.trim()
            if (name == null || !isValidName(name)) {
                call.respond(HttpStatusCode.BadRequest, ErrorResponse(BAD_NAME))
                return@patch
            }
            answer(savedTeams.rename(userId, slot, name))
        }
        delete("/{slot}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val slot = slotOf(slots) ?: return@delete
            answer(savedTeams.delete(userId, slot))
        }
        post("/{slot}/use") {
            val userId = call.requireUserId(sessions) ?: return@post
            val slot = slotOf(slots) ?: return@post
            answer(savedTeams.use(userId, slot))
        }
    }
}

private const val BAD_NAME = "name must be 1 to $MAX_TEAM_NAME characters, none of them control ones"

private fun isValidName(name: String) =
    name.isNotEmpty() && name.codePointCount(0, name.length) <= MAX_TEAM_NAME && name.none { it.isISOControl() }

/** The slot in the path, from 0, or null after answering 404. */
private suspend fun RoutingContext.slotOf(slots: Int): Int? {
    val slot = call.parameters["slot"]?.toIntOrNull()?.takeIf { it in 0 until slots }
    if (slot == null) {
        call.respond(HttpStatusCode.NotFound, ErrorResponse("That team does not exist"))
    }
    return slot
}

private suspend fun io.ktor.server.application.ApplicationCall.refuse(status: HttpStatusCode, message: String, code: String) =
    respond(status, CodedErrorResponse(message, code))

private fun SavedTeam.toResponse() = SavedTeamResponse(
    slot,
    name,
    inUse,
    members.map { (member, state) ->
        SavedMemberResponse(member.copyId, member.pokemonId, member.shiny, member.nickname, state.name.lowercase())
    },
)
