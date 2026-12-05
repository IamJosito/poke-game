package dev.pokegame.sessions

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

private const val TOKEN_BYTES = 32
private val random = SecureRandom()

/**
 * Session tokens are 256 random bits. The browser keeps the token; the database keeps
 * only its SHA-256 hash, so a leaked copy of the database cannot be used to log in.
 * A plain hash is enough here (unlike passwords) because the token is random, not guessable.
 */
object SessionToken {
    fun generate(): String {
        val bytes = ByteArray(TOKEN_BYTES).also(random::nextBytes)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
    }

    fun hash(token: String): String =
        MessageDigest.getInstance("SHA-256").digest(token.toByteArray()).toHexString()
}
