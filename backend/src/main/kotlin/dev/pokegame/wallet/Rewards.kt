package dev.pokegame.wallet

/** Money that changes hands at once: pokédollars and shiny tokens. */
data class Money(val pokedollars: Long = 0, val shinyTokens: Int = 0) {
    operator fun plus(other: Money) = Money(pokedollars + other.pokedollars, shinyTokens + other.shinyTokens)
}

/**
 * What one event paid, with the first capture bonus apart, though already in [total]. A capture
 * says the [rarity] it was paid for, so the player can be shown the breakdown.
 */
data class Earnings(val total: Money, val firstCaptureBonus: Long = 0, val rarity: Rarity? = null) {
    companion object {
        val NONE = Earnings(Money())
    }
}

/** The amounts of [RewardConfig] applied to what happened. Nothing here reads or writes a wallet. */
object Rewards {
    /** A story capture, plus the bonus when it is the first of its species and the tokens when it is shiny. */
    fun storyCapture(pokemonId: Int, shiny: Boolean, firstOfSpecies: Boolean): Earnings {
        val bonus = if (firstOfSpecies) RewardConfig.FIRST_CAPTURE_BONUS else 0
        val rarity = rarityOf(pokemonId)
        val pokedollars = RewardConfig.STORY_CAPTURE.getValue(rarity) + bonus
        val tokens = if (shiny) RewardConfig.SHINY_TOKENS else 0
        return Earnings(Money(pokedollars, tokens), bonus, rarity)
    }

    /** The end of an arcade game with that many captures */
    fun arcadeGame(captures: Int): Earnings {
        if (captures <= 0) {
            return Earnings.NONE
        }
        val pokedollars = (RewardConfig.ARCADE_PER_CAPTURE * captures)
            .coerceIn(RewardConfig.ARCADE_MIN, RewardConfig.ARCADE_MAX)
        return Earnings(Money(pokedollars))
    }

    /** Releasing a copy */
    fun release(): Earnings = Earnings(Money(RewardConfig.RELEASE))
}
