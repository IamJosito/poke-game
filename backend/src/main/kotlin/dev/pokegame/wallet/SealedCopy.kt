package dev.pokegame.wallet

import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.toResponse
import kotlinx.serialization.Serializable
import java.time.Instant
import java.util.UUID

/**
 * A visitor's copy as the server signs it, so the browser cannot make up its stats. Its place in
 * the Boxes and its protection are not part of it, as the browser changes them. [uid] tells apart
 * two copies that are otherwise alike, and is imported once; [starterOf] is the wallet whose
 * starting batch the copy comes from.
 */
@Serializable
data class SealedCopy(
    val uid: String,
    val pokemon: NewPokemon,
    val capturedAt: Long,
    val fromAdmin: Boolean,
    val starterOf: String? = null,
) {
    /** The copy as the browser gets it, which gives it its own id and slot */
    fun toGuestCopy(signer: GuestWalletSigner): CopyResponse = PokemonCopy(
        id = 0,
        pokemonId = pokemon.pokemonId,
        capturedAt = Instant.ofEpochMilli(capturedAt),
        boxNumber = 1,
        boxSlot = 0,
        shiny = pokemon.shiny,
        level = pokemon.level,
        nature = pokemon.nature,
        ability = pokemon.ability,
        gender = pokemon.gender,
        moves = pokemon.moves,
        fromAdmin = fromAdmin,
    ).toResponse(signer.seal(this))

    companion object {
        fun of(
            pokemon: NewPokemon,
            capturedAt: Instant,
            fromAdmin: Boolean,
            uid: String = UUID.randomUUID().toString(),
            starterOf: String? = null,
        ) = SealedCopy(uid, pokemon, capturedAt.toEpochMilli(), fromAdmin, starterOf)
    }
}
