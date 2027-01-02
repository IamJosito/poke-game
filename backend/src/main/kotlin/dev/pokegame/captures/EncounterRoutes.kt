package dev.pokegame.captures

import dev.pokegame.ErrorResponse
import dev.pokegame.items.ItemGain
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.prices.PriceRepository
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.rarityOf
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.RoutingCall
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import java.time.Instant
import java.util.UUID

/** The ball a user threw, for its effect. */
@Serializable
data class CatchRequest(val ball: String? = null)

/** What tells a visitor's encounters from those of others; the first time they have none. */
@Serializable
data class GuestRequest(val guestId: String? = null)

/** The wild Pokémon in front. A visitor also gets the [guestId] the encounter belongs to. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class EncounterResponse(
    val encounterId: String,
    val pokemonId: Int,
    val level: Int,
    val shiny: Boolean,
    val rarity: String,
    val types: List<String>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val guestId: String? = null,
)

/** The item a caught Pokémon held; [money] is what it paid when the user already had it, null when it is new. */
@Serializable
data class CaughtItemResponse(val id: String, val money: Long?)

/**
 * A caught encounter. [copy] is null when [saved] is false. [quantity] is how many of its species a
 * user has, null for a visitor, whose captures pay nothing, so their answer has no [earned] nor
 * [wallet]. [heldItem] is null when it held none, as those of the visitors. [wallet] counts its money,
 * which [earned] leaves out.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CatchResponse(
    val saved: Boolean,
    val copy: CopyResponse?,
    val quantity: Int?,
    val heldItem: CaughtItemResponse? = null,
    // Only accounts have money and reputation, so a visitor's answer leaves these out
    @EncodeDefault(EncodeDefault.Mode.NEVER) val earned: EarningsResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val wallet: WalletResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationGained: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputation: ReputationResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationBoost: ReputationBoost? = null,
)

/** Meeting and catching wild Pokémon in the story mode, with or without an account. */
fun Route.encounterRoutes(
    encounters: EncounterRepository,
    sessions: SessionRepository,
    prices: PriceRepository,
) {
    post("/api/encounters") {
        if (call.hasSession()) {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(HttpStatusCode.Created, encounters.meet(userId).toResponse())
        } else {
            val sent = call.receive<GuestRequest>().guestId
            val guestId = if (sent == null) UUID.randomUUID() else sent.toUuid() ?: return@post call.respondNoGuest()
            call.respond(HttpStatusCode.Created, encounters.meetGuest(guestId).toResponse(guestId))
        }
    }

    // 201 when the copy was kept and 200 when it was not; 404 for an encounter that is not the
    // caller's, 409 for one already caught and 410 for one too old
    put("/api/captures/encounter/{encounterId}") {
        val encounterId = call.parameters["encounterId"]?.toUuid()
        if (call.hasSession()) {
            val userId = call.requireUserId(sessions) ?: return@put
            if (encounterId == null) return@put call.respondRefused(CatchResult.NotFound)
            // The body is optional for users: without it there is no effect bonus
            val ball = runCatching { call.receive<CatchRequest>().ball }.getOrNull()
            when (val result = encounters.catch(userId, encounterId, prices.current(), ball)) {
                is CatchResult.Caught -> {
                    val caught = result.value
                    call.respond(
                        if (caught.copy != null) HttpStatusCode.Created else HttpStatusCode.OK,
                        CatchResponse(
                            caught.copy != null,
                            caught.copy?.toResponse(),
                            caught.quantity,
                            caught.heldItem?.toResponse(),
                            earned = caught.earned.toResponse(),
                            wallet = caught.balance.toResponse(),
                            reputationGained = caught.reputationGained,
                            reputation = caught.reputation.toResponse(),
                            reputationBoost = caught.boost,
                        ),
                    )
                }
                else -> call.respondRefused(result)
            }
        } else {
            val guestId = call.receive<GuestRequest>().guestId?.toUuid() ?: return@put call.respondNoGuest()
            if (encounterId == null) return@put call.respondRefused(CatchResult.NotFound)
            when (val result = encounters.catchGuest(guestId, encounterId)) {
                // Nothing is kept here: only their browser knows whether its Boxes are full
                is CatchResult.Caught -> call.respond(
                    HttpStatusCode.Created,
                    CatchResponse(true, result.value.toGuestCopy().toResponse(), null),
                )
                else -> call.respondRefused(result)
            }
        }
    }
}

private fun ItemGain.toResponse() = CaughtItemResponse(itemId, money)

private fun Encounter.toResponse(guestId: UUID? = null) = EncounterResponse(
    id.toString(),
    pokemon.pokemonId,
    pokemon.level,
    pokemon.shiny,
    rarityOf(pokemon.pokemonId).name.lowercase(),
    Pokedex.species(pokemon.pokemonId).types,
    guestId?.toString(),
)

/** Whether the request says who it is from, so a wrong session is refused and not taken as a visitor */
private fun RoutingCall.hasSession() = request.headers[HttpHeaders.Authorization] != null

private fun String.toUuid(): UUID? = runCatching { UUID.fromString(this) }.getOrNull()

private suspend fun RoutingCall.respondNoGuest() =
    respond(HttpStatusCode.BadRequest, ErrorResponse("guestId is not valid"))

/** The copy a visitor's browser keeps, which gives it its own id and slot */
private fun NewPokemon.toGuestCopy() = PokemonCopy(
    id = 0,
    pokemonId = pokemonId,
    capturedAt = Instant.now(),
    boxNumber = 1,
    boxSlot = 0,
    shiny = shiny,
    level = level,
    nature = nature,
    ability = ability,
    gender = gender,
    moves = moves,
)

private suspend fun RoutingCall.respondRefused(result: CatchResult<*>) = when (result) {
    CatchResult.NotFound -> respond(HttpStatusCode.NotFound, ErrorResponse("That encounter does not exist"))
    CatchResult.AlreadyUsed -> respond(HttpStatusCode.Conflict, ErrorResponse("That Pokémon was already caught"))
    CatchResult.Expired -> respond(HttpStatusCode.Gone, ErrorResponse("That Pokémon is gone"))
    is CatchResult.Caught -> error("A capture is not a refusal")
}
