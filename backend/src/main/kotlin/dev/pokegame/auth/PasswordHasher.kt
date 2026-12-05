package dev.pokegame.auth

import at.favre.lib.crypto.bcrypt.BCrypt

private const val COST = 12

/** Salted bcrypt hashes: a password can be checked against them, but not read back. */
object PasswordHasher {
    /** bcrypt only reads this many bytes, so longer passwords are rejected. */
    const val MAX_BYTES = 72

    private val unknownUserHash by lazy { hash("no user has this password") }

    fun hash(password: String): String = BCrypt.withDefaults().hashToString(COST, password.toCharArray())

    /**
     * A null [hash] still costs a full bcrypt check, so response times do not reveal
     * whether a user exists.
     */
    fun matches(password: String, hash: String?): Boolean {
        if (password.toByteArray().size > MAX_BYTES) return false

        val result = BCrypt.verifyer().verify(password.toCharArray(), hash ?: unknownUserHash)
        return hash != null && result.verified
    }
}
