package dev.pokegame.auth

import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.max

/** Failed logins allowed for a username within [LOGIN_WINDOW]. */
const val MAX_FAILED_LOGINS = 5

val LOGIN_WINDOW: Duration = Duration.ofMinutes(15)

/**
 * Counts the failed logins of each username, so a password cannot be guessed by trying many.
 * Kept in memory: the API runs as a single instance, and a restart only gives a few more tries.
 */
class LoginLimiter(private val clock: Clock = Clock.systemUTC()) {
    private val failures = ConcurrentHashMap<String, List<Instant>>()

    /** Seconds until [username] may try again, or null when it may try now. */
    fun retryAfterSeconds(username: String): Long? {
        val recent = recentFailures(username.lowercase())
        if (recent.size < MAX_FAILED_LOGINS) return null
        val freedAt = recent[recent.size - MAX_FAILED_LOGINS].plus(LOGIN_WINDOW)
        return max(1, Duration.between(clock.instant(), freedAt).plusMillis(999).seconds)
    }

    fun failed(username: String) {
        val key = username.lowercase()
        failures[key] = recentFailures(key) + clock.instant()
        // Housekeeping, so usernames tried once do not pile up
        failures.keys.forEach { other -> if (recentFailures(other).isEmpty()) failures.remove(other) }
    }

    fun succeeded(username: String) {
        failures.remove(username.lowercase())
    }

    private fun recentFailures(key: String): List<Instant> {
        val since = clock.instant().minus(LOGIN_WINDOW)
        return failures[key].orEmpty().filter { it > since }
    }
}
