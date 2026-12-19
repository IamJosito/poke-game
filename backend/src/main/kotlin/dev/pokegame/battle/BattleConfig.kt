package dev.pokegame.battle

/** Who the player is fighting; [reputation] is its multiplier D in tenths */
enum class OpponentKind(val reputation: Int) {
    WILD(10),
    TRAINER(15),
    RIVAL(20),
    LEADER(25),
}

/** [money] is the base reward B in pokédollars. First proposal of the topic, to be balanced. */
enum class TrainerCategory(val money: Int) {
    YOUNGSTER(8),
    BUG_CATCHER(10),
    HIKER(20),
    VETERAN(35),
    RIVAL(50),
    GYM_LEADER(100),
    ELITE_FOUR(150),
    CHAMPION(200),
}

/** How hard the rival plays; [money] is the multiplier D of the money in hundredths */
enum class Difficulty(val money: Int) {
    EASY(100),
    NORMAL(100),
    HARD(125),
    VERY_HARD(150),
    BOSS(200),
}

object BattleConfig {
    /** Moves PokeAPI lists as plain poison which poison badly */
    val BADLY_POISONING = setOf("toxic", "poison-fang")

    /** Damaging moves without power that take as much HP as the level of the user */
    val LEVEL_DAMAGE = setOf("night-shade", "seismic-toss")

    /** Damaging moves without power that take half the HP left of the target */
    val HALF_DAMAGE = setOf("super-fang")

    /** Chances out of 100 */
    const val FULL_PARALYSIS_CHANCE = 25
    const val THAW_CHANCE = 20

    /** Of 3, how often a confused Pokémon hurts itself instead of attacking */
    const val CONFUSION_HITS_OF_THREE = 1
    const val CONFUSION_POWER = 40

    const val STRUGGLE = "struggle"
    const val STRUGGLE_POWER = 50

    /** Percent of its maximum HP the user of Struggle loses */
    const val STRUGGLE_RECOIL = 25

    /** One critical hit in this many, by the critical rate of the move */
    val CRITICAL_ODDS = listOf(24, 8, 2, 1)

    const val MAX_STAGE = 6
    const val TEAM_SIZE = 6
}
