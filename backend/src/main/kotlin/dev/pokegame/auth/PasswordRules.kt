package dev.pokegame.auth

const val MIN_PASSWORD_LENGTH = 8

/**
 * The rules a new password follows, the same ones the web shows while typing it. Returns the
 * error to answer with, or null. Shared by every endpoint that sets a password.
 */
fun passwordError(password: String): String? = when {
    password.length < MIN_PASSWORD_LENGTH -> "password must have at least $MIN_PASSWORD_LENGTH characters"

    password.none { it.isUpperCase() } || password.none { it.isLowerCase() } ->
        "password must have an uppercase and a lowercase letter"

    password.toByteArray().size > PasswordHasher.MAX_BYTES ->
        "password must not exceed ${PasswordHasher.MAX_BYTES} bytes"

    else -> null
}
