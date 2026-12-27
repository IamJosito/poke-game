package dev.pokegame.battle

import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.reputation.ReputationConfig
import dev.pokegame.reputation.reputationOf
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** The most Pokémon a team has */
private const val FULL_TEAM = 6

/**
 * Where the wild Pokémon and the trainers are fought. It opens at a level of [reputation] and does
 * not close again. The rival is of [minLevel] to [maxLevel], the wild Pokémon of its [types] come
 * out twice as often, and its [trainers], by their class, bring [maxPokemon] at most.
 */
@Serializable
data class BattleZone(
    val id: String,
    val number: Int,
    val minLevel: Int,
    val maxLevel: Int,
    val reputation: Int,
    val types: List<String>,
    val trainers: List<String>,
    val maxPokemon: Int,
    val difficulty: Difficulty,
) {
    fun isOpenAt(reputationLevel: Int): Boolean = reputationLevel >= reputation

    /** Whether the user can fight in it. Runs inside the caller's transaction. */
    fun isOpenFor(userId: Long): Boolean = isOpenAt(reputationOf(userId).level)
}

/** The extra money of the streak against trainers, in percentages: [bonusPerWin] each win up to [maxBonus]. */
@Serializable
data class StreakBonus(val bonusPerWin: Int, val maxBonus: Int) {
    // The most wins that count are found first, so a huge streak cannot overflow
    fun of(streak: Int): Int = minOf(streak, maxBonus / bonusPerWin + 1).times(bonusPerWin).coerceIn(0, maxBonus)
}

/**
 * The zones, from the first to the last, and the extra of the streak, read from
 * `resources/battle/zones.json` so they can be tuned without touching the logic. The legendaries
 * come out from the zone number [legendariesFrom] on.
 */
@Serializable
data class BattleZones(val streak: StreakBonus, val legendariesFrom: Int, val zones: List<BattleZone>) {
    fun zone(id: String): BattleZone? = zones.find { it.id == id }

    fun hasLegendaries(zone: BattleZone): Boolean = zone.number >= legendariesFrom

    private fun validate() {
        require(zones.isNotEmpty() && zones.map { it.number } == (1..zones.size).toList()) {
            "the zones must be listed in order, from 1"
        }
        require(zones.distinctBy { it.id }.size == zones.size) { "two zones have the same id" }
        // Who has never entered is told from who has by the zones already seen
        require(zones.first().reputation == 1) { "the first zone must be open from the start" }
        require(zones.zipWithNext().all { (zone, next) -> zone.reputation <= next.reputation }) {
            "a zone cannot open before the previous one"
        }
        require(legendariesFrom in 1..zones.size) { "there is no zone $legendariesFrom" }
        require(streak.bonusPerWin > 0 && streak.maxBonus >= 0) { "the extra of the streak is invalid" }
        for (zone in zones) {
            require(zone.minLevel in 1..zone.maxLevel && zone.maxLevel <= MAX_LEVEL) { "${zone.id} has invalid levels" }
            require(zone.reputation <= ReputationConfig.MAX_LEVEL) { "${zone.id} can never be opened" }
            require(zone.types.isNotEmpty() && TYPES.containsAll(zone.types)) { "${zone.id} has an unknown type" }
            require(zone.trainers.isNotEmpty()) { "${zone.id} has no trainers" }
            require(TrainerCategory.entries.map { it.name }.containsAll(zone.trainers)) {
                "${zone.id} has an unknown trainer"
            }
            require(zone.maxPokemon in 1..FULL_TEAM) { "${zone.id} has an invalid team" }
        }
    }

    companion object {
        fun parse(json: String): BattleZones = Json.decodeFromString<BattleZones>(json).also { it.validate() }

        fun load(): BattleZones = parse(
            checkNotNull(BattleZones::class.java.getResourceAsStream("/battle/zones.json")) {
                "zones.json is missing"
            }.use { it.readBytes().decodeToString() },
        )
    }
}
