package dev.pokegame.auth

import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

private const val ALGORITHM = "HmacSHA256"
private const val MIN_KEY_LENGTH = 32

/**
 * Turns an email into the value stored in the database. The same email always gives the
 * same hash, so an account can be found from the address its owner types, while the key,
 * kept out of the database, prevents guessing addresses from a leaked copy of it.
 * Changing the key makes every stored hash useless.
 */
class EmailHasher(key: String) {
    init {
        require(key.length >= MIN_KEY_LENGTH) {
            "The email hash key must have at least $MIN_KEY_LENGTH characters"
        }
    }

    private val secretKey = SecretKeySpec(key.toByteArray(), ALGORITHM)

    /** Ignores case and surrounding spaces. */
    fun hash(email: String): String {
        val mac = Mac.getInstance(ALGORITHM).apply { init(secretKey) }
        return mac.doFinal(email.trim().lowercase().toByteArray()).toHexString()
    }
}
