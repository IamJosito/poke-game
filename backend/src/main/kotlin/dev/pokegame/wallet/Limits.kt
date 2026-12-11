package dev.pokegame.wallet

/** The most a trainer can hold. Whatever would go past it is not added. */
object Limits {
    const val MAX_POKEDOLLARS: Long = 999_999
    const val MAX_SHINY_TOKENS: Int = 999

    /** Of each item that is not unique, such as a ball or a berry */
    const val MAX_ITEMS: Int = 999
}

/**
 * [current] after adding [delta], without going past [max]. Taking away is never limited, and a
 * value already above [max] is not trimmed, it only stops growing.
 */
fun addCapped(current: Long, delta: Long, max: Long): Long = when {
    delta <= 0 -> current + delta
    current >= max -> current
    else -> minOf(current + delta, max)
}

fun addCapped(current: Int, delta: Int, max: Int): Int = addCapped(current.toLong(), delta.toLong(), max.toLong()).toInt()

/** [this] plus [other], each currency up to its limit. */
fun Money.plusCapped(other: Money) = Money(
    addCapped(pokedollars, other.pokedollars, Limits.MAX_POKEDOLLARS),
    addCapped(shinyTokens, other.shinyTokens, Limits.MAX_SHINY_TOKENS),
)
