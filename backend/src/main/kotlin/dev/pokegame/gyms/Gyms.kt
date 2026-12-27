package dev.pokegame.gyms

import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.Species
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** How many medals there are */
const val MEDALS = 8

/** The level asked for where none is */
internal const val ANY_LEVEL = 1

/** Where its tables are in `resources/gyms` */
private val GymDifficulty.folder: String get() = if (this == GymDifficulty.NORMAL) "" else "$id/"

/** One of the Pokémon of a leader, always the same: the [species] by its name in the Pokédex. */
@Serializable
data class LeaderPokemon(
    val species: String,
    val level: Int,
    val nature: String,
    val ability: String,
    val heldItem: String? = null,
    val moves: List<String>,
)

/** A gym leader, with the id of `Trainer/catalog/rivals.json` of the frontend, and their [team], the ace last. */
@Serializable
data class GymLeader(
    val id: String,
    val medal: Int,
    val type: String,
    val region: String,
    val team: List<LeaderPokemon>,
) {
    val minLevel: Int get() = team.minOf { it.level }
    val maxLevel: Int get() = team.maxOf { it.level }
}

/** What beating a leader pays, apart from the experience; [itemId] is an item to hold. */
data class GymReward(val money: Int, val reputation: Int = 0, val itemId: String? = null)

/** What the leaders of a [medal] pay: [money] and [reputation] the first time, and [repeatMoney] the next ones. */
@Serializable
data class MedalReward(val medal: Int, val money: Int, val reputation: Int, val repeatMoney: Int)

/** The rewards of the leaders, by medal and, on the first win, the item of [items] each one gives, and those of the [league]. */
@Serializable
data class GymRewards(val medals: List<MedalReward>, val items: Map<String, String>, val league: LeagueRewards)

/**
 * The gym leaders, from the weakest to the strongest, the [league] that comes after them and what they all
 * pay in a [difficulty], read from `resources/gyms` so they can be tuned without touching the logic.
 */
class Gyms(
    val leaders: List<GymLeader>,
    private val rewards: GymRewards,
    leagueRivals: LeagueRivals,
    private val difficulty: GymDifficulty = GymDifficulty.NORMAL,
) {
    val league = League(leagueRivals, rewards.league, difficulty)

    init {
        require(leaders.distinctBy { it.id }.size == leaders.size) { "two leaders have the same id" }
        require(leaders.map { it.medal } == leaders.map { it.medal }.sorted()) { "the leaders must go by medal" }
        require(leaders.map { it.medal }.toSet() == (1..MEDALS).toSet()) { "there is a medal without leaders" }
        require(rewards.medals.map { it.medal } == (1..MEDALS).toList()) { "each medal needs its reward, in order" }
        require(rewards.medals.all { it.money > 0 && it.reputation > 0 && it.repeatMoney > 0 }) { "a reward is empty" }
        require(rewards.items.keys == leaders.map { it.id }.toSet()) { "each leader needs an item" }
        for (leader in leaders) {
            require(leader.team.isNotEmpty()) { "${leader.id} has no team" }
            for (pokemon in leader.team) require(isKnown(pokemon)) { "there is no ${pokemon.species}" }
            require(HeldItemCatalog.isObject(rewards.items.getValue(leader.id))) { "the item of ${leader.id} is unknown" }
        }
    }

    fun leader(id: String): GymLeader? = leaders.find { it.id == id }

    /** The level each Pokémon of the player must have: that of the weakest one of the leader, unless it is they who are capped */
    fun requiredLevel(leader: GymLeader): Int = if (difficulty.levelCap == null) leader.minLevel else ANY_LEVEL

    fun leadersOf(medal: Int): List<GymLeader> = leaders.filter { it.medal == medal }

    /** What [leader] pays the first time, or any other one */
    fun reward(leader: GymLeader, firstWin: Boolean): GymReward {
        val reward = rewards.medals[leader.medal - 1]
        return if (firstWin) {
            GymReward(reward.money, reward.reputation, rewards.items.getValue(leader.id))
        } else {
            GymReward(reward.repeatMoney)
        }
    }

    /** The medals of who has [beaten] those leaders, by their ids: any one of them gives it */
    fun medals(beaten: Set<String>): Set<Int> = leaders.filter { it.id in beaten }.map { it.medal }.toSet()

    companion object {
        private val SPECIES: Map<String, Species> by lazy { Pokedex.species.associateBy { it.name } }

        fun isKnown(pokemon: LeaderPokemon): Boolean = pokemon.species in SPECIES

        fun speciesOf(pokemon: LeaderPokemon): Species = SPECIES.getValue(pokemon.species)

        /** Whether the leaders of [medal] can be fought: those of the first one always, the rest after the one before */
        fun isOpen(medal: Int, medals: Set<Int>): Boolean = medal == 1 || medal - 1 in medals

        fun load(difficulty: GymDifficulty = GymDifficulty.NORMAL): Gyms = Gyms(
            read(difficulty, "leaders"),
            read(difficulty, "rewards"),
            read(difficulty, "league"),
            difficulty,
        )

        private inline fun <reified T> read(difficulty: GymDifficulty, name: String): T = Json.decodeFromString(
            checkNotNull(Gyms::class.java.getResourceAsStream("/gyms/${difficulty.folder}$name.json")) {
                "$name.json is missing"
            }.use { it.readBytes().decodeToString() },
        )
    }
}

/** The gyms of each difficulty: the same leaders with other teams, medals and rewards */
class GymLeagues(private val all: Map<GymDifficulty, Gyms>) {
    operator fun get(difficulty: GymDifficulty): Gyms = all.getValue(difficulty)

    companion object {
        fun load(): GymLeagues = GymLeagues(GymDifficulty.entries.associateWith { Gyms.load(it) })
    }
}
