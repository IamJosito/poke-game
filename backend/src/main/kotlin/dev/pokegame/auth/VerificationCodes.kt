package dev.pokegame.auth

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

private const val ALGORITHM = "HmacSHA256"
private const val CODE_DIGITS = 6
private val random = SecureRandom()

/** Six random digits, such as `042917`. */
fun randomCode(): String = (0 until CODE_DIGITS).joinToString("") { random.nextInt(10).toString() }

/**
 * The codes sent by email are stored only as a keyed hash: with just a million possible codes, a
 * plain hash of a leaked row would give the code away at once. [generate] can be replaced in tests.
 */
class VerificationCodes(key: String, private val generate: () -> String = ::randomCode) {
    // Prefixed so that the same key gives other hashes than those of the emails
    private val secretKey = SecretKeySpec("verification-code:$key".toByteArray(), ALGORITHM)

    fun newCode(): String = generate()

    fun hash(code: String): String {
        val mac = Mac.getInstance(ALGORITHM).apply { init(secretKey) }
        return mac.doFinal(code.trim().toByteArray()).toHexString()
    }

    /** False when [hash] is null, which no code matches. Takes the same time whatever the code. */
    fun matches(code: String, hash: String?): Boolean {
        val expected = (hash ?: "").toByteArray()
        return MessageDigest.isEqual(hash(code).toByteArray(), expected) && hash != null
    }
}
