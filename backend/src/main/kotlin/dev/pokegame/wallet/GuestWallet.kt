package dev.pokegame.wallet

import dev.pokegame.captures.MAX_POKEMON_ID
import dev.pokegame.shop.ActiveBerry
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.security.MessageDigest
import java.time.Instant
import java.util.Base64
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * What a visitor without an account has earned and bought. [id] tells one wallet from another so it
 * is added to an account only once, [bonusSpecies] are the species whose first capture bonus it
 * paid, [items] the inventory, [cosmetics] the card styles and sprites bought, [starterGiven]
 * whether it got the starter pack of balls and [activeBerry] the last berry used and when it ends,
 * which the server checks against its own clock.
 */
data class GuestWallet(
    val id: UUID,
    val money: Money,
    val bonusSpecies: Set<Int>,
    val items: Map<String, Int> = emptyMap(),
    val cosmetics: Set<String> = emptySet(),
    val starterGiven: Boolean = false,
    val activeBerry: ActiveBerry? = null,
) {
    companion object {
        fun empty() = GuestWallet(UUID.randomUUID(), Money(), emptySet())
    }
}

@Serializable
private data class Payload(
    val id: String,
    val pokedollars: Long,
    val shinyTokens: Int,
    val species: List<Int>,
    val items: Map<String, Int> = emptyMap(),
    val cosmetics: List<String> = emptyList(),
    val starter: Boolean = false,
    val berry: String? = null,
    val berryEndsAt: Long? = null,
    val v: Int = 1,
)

private val itemPattern = Regex("[a-z0-9-]{1,32}")
private val cosmeticPattern = Regex("[a-zA-Z-]{1,20}:[a-z0-9-]{1,64}")

private const val ALGORITHM = "HmacSHA256"

/** Wallets before this version list species caught before 1.5.0, whose bonus is paid again */
private const val WALLET_VERSION = 2

/** A sealed copy is far shorter than this */
private const val MAX_SEAL_LENGTH = 2_000

/** Far more than a wallet with every species needs, so a request cannot make the server read a huge text. */
private const val MAX_TOKEN_LENGTH = 16_000

/**
 * The browser keeps a visitor's wallet, but it cannot change it: the wallet travels as a token the
 * server signed, and the server only takes back tokens with a valid signature. The key is derived
 * from the one the server already has, so there is no new secret to set up.
 *
 * A visitor's copies of Pokémon are sealed the same way, with a key of their own.
 */
class GuestWalletSigner(key: String) {
    private val secretKey = derive(key, "guest-wallet")
    private val copyKey = derive(key, "guest-copy")
    private val encoder = Base64.getUrlEncoder().withoutPadding()
    private val decoder = Base64.getUrlDecoder()

    fun sign(wallet: GuestWallet): String {
        val payload = Json.encodeToString(
            Payload(
                wallet.id.toString(),
                wallet.money.pokedollars,
                wallet.money.shinyTokens,
                wallet.bonusSpecies.sorted(),
                wallet.items.filterValues { it > 0 }.toSortedMap(),
                wallet.cosmetics.sorted(),
                wallet.starterGiven,
                wallet.activeBerry?.id,
                wallet.activeBerry?.endsAt?.toEpochMilli(),
                WALLET_VERSION,
            ),
        ).toByteArray()
        return signed(payload, secretKey)
    }

    fun seal(copy: SealedCopy): String = signed(Json.encodeToString(copy).toByteArray(), copyKey)

    /** The copy in [seal], or null when this server did not sign it. */
    fun open(seal: String): SealedCopy? = runCatching {
        verified(seal, copyKey, MAX_SEAL_LENGTH)?.let { Json.decodeFromString<SealedCopy>(it.decodeToString()) }
    }.getOrNull()

    /** The wallet in [token], or null when it was not signed by this server or makes no sense. */
    fun read(token: String): GuestWallet? = runCatching {
        val payload = verified(token, secretKey, MAX_TOKEN_LENGTH) ?: return null
        val decoded = Json.decodeFromString<Payload>(payload.decodeToString())
        if (
            decoded.pokedollars < 0 ||
            decoded.shinyTokens < 0 ||
            decoded.species.any { it !in 1..MAX_POKEMON_ID } ||
            decoded.items.any { (id, quantity) -> !itemPattern.matches(id) || quantity < 0 } ||
            decoded.cosmetics.any { !cosmeticPattern.matches(it) } ||
            (decoded.berry == null) != (decoded.berryEndsAt == null) ||
            (decoded.berry != null && BerryConfig.berry(decoded.berry) == null)
        ) {
            return null
        }
        GuestWallet(
            UUID.fromString(decoded.id),
            Money(decoded.pokedollars, decoded.shinyTokens),
            if (decoded.v < WALLET_VERSION) emptySet() else decoded.species.toSet(),
            decoded.items,
            decoded.cosmetics.toSet(),
            decoded.starter,
            decoded.berry?.let { ActiveBerry(it, Instant.ofEpochMilli(checkNotNull(decoded.berryEndsAt))) },
        )
    }.getOrNull()

    private fun signed(payload: ByteArray, key: SecretKeySpec) =
        "${encoder.encodeToString(payload)}.${encoder.encodeToString(mac(payload, key))}"

    /** What was signed with [key], or null when it was not. */
    private fun verified(token: String, key: SecretKeySpec, maxLength: Int): ByteArray? {
        if (token.length > maxLength) {
            return null
        }
        val (body, signature) = token.split('.').takeIf { it.size == 2 } ?: return null
        val payload = decoder.decode(body)
        return payload.takeIf { MessageDigest.isEqual(mac(payload, key), decoder.decode(signature)) }
    }

    private fun mac(payload: ByteArray, key: SecretKeySpec): ByteArray =
        Mac.getInstance(ALGORITHM).apply { init(key) }.doFinal(payload)

    private fun derive(key: String, purpose: String) = SecretKeySpec(
        Mac.getInstance(ALGORITHM).apply { init(SecretKeySpec(key.toByteArray(), ALGORITHM)) }
            .doFinal(purpose.toByteArray()),
        ALGORITHM,
    )
}
