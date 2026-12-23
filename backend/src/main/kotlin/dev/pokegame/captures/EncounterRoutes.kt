package dev.pokegame.captures

import dev.pokegame.ErrorResponse
import dev.pokegame.items.ItemGain
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.prices.PriceRepository
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.shop.Berries
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.GuestWallet
import dev.pokegame.wallet.GuestWalletSigner
import dev.pokegame.wallet.Rewards
import dev.pokegame.wallet.SealedCopy
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.plusCapped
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
import java.time.Clock
import java.util.UUID

/** A visitor's wallet so far, if they have one. A user may say the [ball] thrown, for its effect. */
@Serializable
data class EncounterRequest(val token: String? = null, val ball: String? = null)

/** The wild Pokémon in front. A visitor also gets the [token] the encounter belongs to. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class EncounterResponse(
    val encounterId: String,
    val pokemonId: Int,
    val level: Int,
    val shiny: Boolean,
    val rarity: String,
    val types: List<String>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val token: String? = null,
)

/** The item a caught Pokémon held; [money] is what it paid when the user already had it, null when it is new. */
@Serializable
data class CaughtItemResponse(val id: String, val money: Long?)

/**
 * A caught encounter. [copy] is null when [saved] is false. [quantity] is how many of its species a
 * user has, null for a visitor, who also gets the new [token]. [heldItem] is null when it held none,
 * as those of the visitors. [wallet] counts its money, which [earned] leaves out.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CatchResponse(
    val saved: Boolean,
    val copy: CopyResponse?,
    val quantity: Int?,
    val earned: EarningsResponse,
    val wallet: WalletResponse,
    val heldItem: CaughtItemResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val token: String? = null,
    // Only accounts have reputation, so a visitor's answer leaves these out
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationGained: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputation: ReputationResponse? = null,
)

/** Meeting and catching wild Pokémon in the story mode, with or without an account. */
fun Route.encounterRoutes(
    encounters: EncounterRepository,
    sessions: SessionRepository,
    signer: GuestWalletSigner,
    prices: PriceRepository,
    clock: Clock = Clock.systemUTC(),
) {
    post("/api/encounters") {
        if (call.hasSession()) {
            val userId = call.requireUserId(sessions) ?: return@post
            call.respond(HttpStatusCode.Created, encounters.meet(userId).toResponse())
        } else {
            val wallet = call.readWallet(signer, startNew = true) ?: return@post
            val encounter = encounters.meetGuest(
                wallet.id,
                Berries.working(wallet.activeBerry, clock.instant()),
                wallet.bonusSpecies.intersect(UNIQUE_POKEMON),
            )
            call.respond(HttpStatusCode.Created, encounter.toResponse(signer.sign(wallet)))
        }
    }

    // 201 when the copy was kept and 200 when it was not; 404 for an encounter that is not the
    // caller's, 409 for one already caught and 410 for one too old
    put("/api/captures/encounter/{encounterId}") {
        val encounterId = call.parameters["encounterId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
        if (call.hasSession()) {
            val userId = call.requireUserId(sessions) ?: return@put
            if (encounterId == null) return@put call.respondRefused(CatchResult.NotFound)
            // The body is optional for users: without it there is no effect bonus
            val ball = runCatching { call.receive<EncounterRequest>().ball }.getOrNull()
            when (val result = encounters.catch(userId, encounterId, prices.current(), ball)) {
                is CatchResult.Caught -> {
                    val caught = result.value
                    call.respond(
                        if (caught.copy != null) HttpStatusCode.Created else HttpStatusCode.OK,
                        CatchResponse(
                            caught.copy != null,
                            caught.copy?.toResponse(),
                            caught.quantity,
                            caught.earned.toResponse(),
                            caught.balance.toResponse(),
                            heldItem = caught.heldItem?.toResponse(),
                            reputationGained = caught.reputationGained,
                            reputation = caught.reputation.toResponse(),
                        ),
                    )
                }
                else -> call.respondRefused(result)
            }
        } else {
            val wallet = call.readWallet(signer, startNew = false) ?: return@put
            if (encounterId == null) return@put call.respondRefused(CatchResult.NotFound)
            when (val result = encounters.catchGuest(wallet.id, encounterId)) {
                is CatchResult.Caught -> {
                    val pokemon = result.value
                    val now = clock.instant()
                    val earned = Rewards.storyCapture(
                        pokemon.pokemonId,
                        pokemon.shiny,
                        pokemon.pokemonId !in wallet.bonusSpecies,
                        Berries.working(wallet.activeBerry, now),
                    )
                    val next = wallet.copy(
                        money = wallet.money.plusCapped(earned.total),
                        bonusSpecies = wallet.bonusSpecies + pokemon.pokemonId,
                    )
                    // Only the browser knows whether its Boxes are full and where to put it
                    val copy = SealedCopy.of(pokemon, now, fromAdmin = false).toGuestCopy(signer)
                    call.respond(
                        HttpStatusCode.Created,
                        CatchResponse(
                            true,
                            copy,
                            null,
                            earned.toResponse(),
                            next.money.toResponse(),
                            token = signer.sign(next),
                        ),
                    )
                }
                else -> call.respondRefused(result)
            }
        }
    }
}

private fun ItemGain.toResponse() = CaughtItemResponse(itemId, money)

private fun Encounter.toResponse(token: String? = null) = EncounterResponse(
    id.toString(),
    pokemon.pokemonId,
    pokemon.level,
    pokemon.shiny,
    rarityOf(pokemon.pokemonId).name.lowercase(),
    Pokedex.species(pokemon.pokemonId).types,
    token,
)

/** Whether the request says who it is from, so a wrong session is refused and not taken as a visitor */
private fun RoutingCall.hasSession() = request.headers[HttpHeaders.Authorization] != null

/** The visitor's wallet, a new one without a token when [startNew], or null after answering 400. */
private suspend fun RoutingCall.readWallet(signer: GuestWalletSigner, startNew: Boolean): GuestWallet? {
    val token = receive<EncounterRequest>().token
    val wallet = if (token == null && startNew) GuestWallet.empty() else token?.let(signer::read)
    if (wallet == null) {
        respond(HttpStatusCode.BadRequest, ErrorResponse("token is not a wallet signed by this server"))
    }
    return wallet
}

private suspend fun RoutingCall.respondRefused(result: CatchResult<*>) = when (result) {
    CatchResult.NotFound -> respond(HttpStatusCode.NotFound, ErrorResponse("That encounter does not exist"))
    CatchResult.AlreadyUsed -> respond(HttpStatusCode.Conflict, ErrorResponse("That Pokémon was already caught"))
    CatchResult.Expired -> respond(HttpStatusCode.Gone, ErrorResponse("That Pokémon is gone"))
    is CatchResult.Caught -> error("A capture is not a refusal")
}
