package dev.pokegame.battle

/** Who the player is fighting; [reputation] is its multiplier D in tenths */
enum class OpponentKind(val reputation: Int) {
    WILD(10),
    TRAINER(15),
    RIVAL(20),
    LEADER(25),

    /** Another player: the engine gives no rewards for it */
    FRIEND(0),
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
    const val INFATUATION_CHANCE = 50
    const val SHED_SKIN_CHANCE = 33
    const val STENCH_CHANCE = 10

    /** Of 3, how often a confused Pokémon hurts itself instead of attacking */
    const val CONFUSION_HITS_OF_THREE = 1
    const val CONFUSION_POWER = 40

    const val TELEPORT = "teleport"
    const val TRANSFORM = "transform"
    const val FUTURE_SIGHT = "future-sight"

    const val HAZE = "haze"
    const val BATON_PASS = "baton-pass"

    /** Another one of the target takes its place */
    val DRIVING_OUT = setOf("roar", "whirlwind")

    /** Out of the question under Gravity */
    val AIRBORNE = setOf("high-jump-kick", "splash", "magnet-rise")

    /** Those Protect does not stop, among the ones that reach the Pokémon in front */
    val UNPROTECTED = setOf(
        "block", "curse", "feint", "future-sight", "mean-look", "play-nice", "roar", "transform", "whirlwind",
        "conversion-2", "psych-up", "role-play",
        // Still disabled
        "after-you",
    )

    /** They take down Reflect and Light Screen */
    val SCREEN_BREAKING = setOf("brick-break")

    /** The user faints, even if the move fails */
    val SELF_FAINTING = setOf("self-destruct", "explosion")

    /** The turn after hitting is lost */
    val RECHARGING = setOf("hyper-beam", "giga-impact")

    /** They take a turn before hitting; the message tells it */
    val CHARGING = mapOf(
        "solar-beam" to MessageKey.CHARGING_SOLAR_BEAM,
        "sky-attack" to MessageKey.CHARGING_SKY_ATTACK,
        "dig" to MessageKey.DUG_UNDERGROUND,
        "dive" to MessageKey.DIVED,
    )

    /** Out of reach while charging, except for these moves, which then have double power */
    val HIDING = mapOf("dig" to setOf("earthquake"), "dive" to setOf("surf", "whirlpool"))

    /** They go on for 2 or 3 turns and leave the user confused */
    val RAMPAGES = setOf("thrash", "outrage", "petal-dance")
    const val UPROAR = "uproar"
    const val UPROAR_TURNS = 3
    const val ROLLOUT = "rollout"
    const val ROLLOUT_TURNS = 5

    val TRAPPING = setOf("bind", "wrap", "fire-spin", "whirlpool", "sand-tomb")
    const val TRAP_REMOVER = "rapid-spin"

    /** 4 or 5 of them hurt, as the count ends on the one that frees it */
    const val MIN_TRAP_COUNT = 5

    /** Part of its maximum HP a trapped Pokémon loses each turn */
    const val TRAP_DAMAGE = 8

    /** The user loses half its maximum HP when they do not hit */
    val CRASHING = setOf("high-jump-kick", "axe-kick")

    /** Chance out of 100 that Axe Kick confuses */
    const val AXE_KICK_CONFUSION = 30

    /** Percent of recoil of the moves PokeAPI gives none */
    val EXTRA_RECOIL = mapOf("wave-crash" to 33)

    /** Double power against a Pokémon that used Minimize */
    val STOMPING = setOf("stomp", "body-slam", "dragon-rush", "heavy-slam")

    val ALWAYS_CRITICAL = setOf("storm-throw")

    /** Special moves that hit the Defense */
    val HITS_DEFENSE = setOf("psyshock", "psystrike")

    /** Belch needs to have eaten a berry, which is not looked at yet */
    val ALWAYS_FAILING = setOf("belch")

    const val STOCKPILE_LIMIT = 3

    /** Coins Pay Day drops by each level of the user */
    const val PAY_DAY_COINS = 5

    /** Turns chained in one answer at most, over the longest lock there is */
    const val MAX_CHAINED_TURNS = 10

    const val STRUGGLE = "struggle"
    const val STRUGGLE_POWER = 50

    /** Percent of its maximum HP the user of Struggle loses */
    const val STRUGGLE_RECOIL = 25

    /** One critical hit in this many, by the critical rate of the move */
    val CRITICAL_ODDS = listOf(24, 8, 2, 1)

    const val MAX_STAGE = 6
    const val TEAM_SIZE = 6
}
