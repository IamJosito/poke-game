package dev.pokegame.wallet

import dev.pokegame.captures.MAX_POKEMON_ID
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.security.MessageDigest
import java.util.Base64
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * What a visitor without an account has earned. [id] tells one wallet from another so it is added
 * to an account only once, and [bonusSpecies] are the species whose first capture bonus it paid.
 */
data class GuestWallet(val id: UUID, val money: Money, val bonusSpecies: Set<Int>) {
    companion object {
        fun empty() = GuestWallet(UUID.randomUUID(), Money(), emptySet())
    }
}

@Serializable
private data class Payload(val id: String, val pokedollars: Long, val shinyTokens: Int, val species: List<Int>)

private const val ALGORITHM = "HmacSHA256"

/** Far more than a wallet with every species needs, so a request cannot make the server read a huge text. */
private const val MAX_TOKEN_LENGTH = 16_000

/**
 * The browser keeps a visitor's wallet, but it cannot change it: the wallet travels as a token the
 * server signed, and the server only takes back tokens with a valid signature. The key is derived
 * from the one the server already has, so there is no new secret to set up.
 */
class GuestWalletSigner(key: String) {
    private val secretKey = SecretKeySpec(
        Mac.getInstance(ALGORITHM).apply { init(SecretKeySpec(key.toByteArray(), ALGORITHM)) }
            .doFinal("guest-wallet".toByteArray()),
        ALGORITHM,
    )
    private val encoder = Base64.getUrlEncoder().withoutPadding()
    private val decoder = Base64.getUrlDecoder()

    fun sign(wallet: GuestWallet): String {
        val payload = Json.encodeToString(
            Payload(
                wallet.id.toString(),
                wallet.money.pokedollars,
                wallet.money.shinyTokens,
                wallet.bonusSpecies.sorted(),
            ),
        ).toByteArray()
        return "${encoder.encodeToString(payload)}.${encoder.encodeToString(mac(payload))}"
    }

    /** The wallet in [token], or null when it was not signed by this server or makes no sense. */
    fun read(token: String): GuestWallet? = runCatching {
        if (token.length > MAX_TOKEN_LENGTH) {
            return null
        }
        val (body, signature) = token.split('.').takeIf { it.size == 2 } ?: return null
        val payload = decoder.decode(body)
        if (!MessageDigest.isEqual(mac(payload), decoder.decode(signature))) {
            return null
        }
        val decoded = Json.decodeFromString<Payload>(payload.decodeToString())
        if (decoded.pokedollars < 0 || decoded.shinyTokens < 0 || decoded.species.any { it !in 1..MAX_POKEMON_ID }) {
            return null
        }
        GuestWallet(UUID.fromString(decoded.id), Money(decoded.pokedollars, decoded.shinyTokens), decoded.species.toSet())
    }.getOrNull()

    private fun mac(payload: ByteArray): ByteArray =
        Mac.getInstance(ALGORITHM).apply { init(secretKey) }.doFinal(payload)
}
