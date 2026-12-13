package dev.pokegame.admin

import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeParseException

/** When the count of uses starts again. DAILY and DATES count by UTC day. */
enum class LimitReset { DAILY, HOURS, DAYS, WEEKS, DATES }

/** The most uses a limit may give, and the longest period, in its unit. */
const val MAX_LIMIT = 99

/**
 * How many times a TESTER may apply a set in each period. [every] only for HOURS, DAYS and WEEKS;
 * [from] and [to], both included, only for DATES.
 */
data class SetLimit(
    val uses: Int,
    val reset: LimitReset,
    val every: Int? = null,
    val from: LocalDate? = null,
    val to: LocalDate? = null,
) {
    /** How long a period lasts from its first use, null when it is a UTC day. */
    val window: Duration?
        get() = when (reset) {
            LimitReset.HOURS -> Duration.ofHours(1)
            LimitReset.DAYS -> Duration.ofDays(1)
            LimitReset.WEEKS -> Duration.ofDays(7)
            LimitReset.DAILY, LimitReset.DATES -> null
        }?.multipliedBy(checkNotNull(every).toLong())

    fun isExpired(now: Instant): Boolean = to != null && utcDay(now) > to

    fun toBody() = LimitBody(uses, reset.name, every, from?.toString(), to?.toString())

    companion object {
        /** The limit of a set saved without one. */
        val DEFAULT = SetLimit(5, LimitReset.DAILY)
    }
}

/** A limit as the API reads and writes it, without the fields it does not use; dates are `YYYY-MM-DD`. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class LimitBody(
    val uses: Int? = null,
    val reset: String? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val every: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val from: String? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val to: String? = null,
) {
    /** The limit, or null when it is not valid. */
    fun toLimit(): SetLimit? {
        val uses = uses?.takeIf { it in 1..MAX_LIMIT } ?: return null
        val reset = LimitReset.entries.firstOrNull { it.name == reset } ?: return null
        return when (reset) {
            LimitReset.DAILY -> SetLimit(uses, reset).takeIf { every == null && from == null && to == null }
            LimitReset.HOURS, LimitReset.DAYS, LimitReset.WEEKS -> SetLimit(uses, reset, every)
                .takeIf { every != null && every in 1..MAX_LIMIT && from == null && to == null }
            LimitReset.DATES -> {
                val first = parseDay(from) ?: return null
                val last = parseDay(to) ?: return null
                SetLimit(uses, reset, from = first, to = last).takeIf { every == null && first <= last }
            }
        }
    }
}

private val DAY = Regex("""\d{4}-\d{2}-\d{2}""")

private fun parseDay(text: String?): LocalDate? {
    if (text == null || !DAY.matches(text)) return null
    return try {
        LocalDate.parse(text)
    } catch (_: DateTimeParseException) {
        null
    }
}

/** The uses an account made in a period that began with the one at [windowStart]. */
data class Usage(val used: Int, val windowStart: Instant)

/**
 * What an account has left of a set. [current] is its usage while it counts. A window that has not
 * started yet, or is over, has no [startedAt] nor [resetsAt].
 */
data class LimitPeriod(
    val current: Usage?,
    val usesLeft: Int,
    val startedAt: Instant?,
    val resetsAt: Instant?,
    val expiresAt: Instant?,
)

private fun utcDay(instant: Instant): LocalDate = LocalDate.ofInstant(instant, ZoneOffset.UTC)

private fun startOf(day: LocalDate): Instant = day.atStartOfDay().toInstant(ZoneOffset.UTC)

/** The period of [limit] at [now] after [usage], or null when the set is not offered then. */
fun periodOf(limit: SetLimit, usage: Usage?, now: Instant): LimitPeriod? {
    val today = utcDay(now)
    if (limit.isExpired(now) || limit.from != null && today < limit.from) return null
    val window = limit.window
    // Changing the limit keeps the count: only the end of the period starts it again
    val current = usage?.takeIf {
        if (window == null) utcDay(it.windowStart) == today else now < it.windowStart + window
    }
    return LimitPeriod(
        current = current,
        usesLeft = maxOf(0, limit.uses - (current?.used ?: 0)),
        startedAt = if (window == null) startOf(today) else current?.windowStart,
        resetsAt = if (window == null) startOf(today.plusDays(1)) else current?.let { it.windowStart + window },
        expiresAt = limit.to?.let { startOf(it.plusDays(1)) },
    )
}
