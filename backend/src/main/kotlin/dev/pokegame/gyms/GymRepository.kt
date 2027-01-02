package dev.pokegame.gyms

import dev.pokegame.battle.BattleMode
import dev.pokegame.candy.MEDAL_CANDIES
import dev.pokegame.candy.giveCandies
import dev.pokegame.battle.battleWaits
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.database.InstantColumnType
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.battleBoost
import dev.pokegame.reputation.battleStreakOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import java.time.Instant
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.fameOf

private object GymWins : Table("gym_wins") {
    val userId = long("user_id")
    val difficulty = varchar("difficulty", 8)
    val leader = varchar("leader", 20)
    val wonAt = registerColumn("won_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, difficulty, leader)
}

/**
 * Each league has its own leaders, wins and medals; [id] is how it is saved and how the API names it. With a
 * [levelCap] the Pokémon of the player above it fight at that level, and none is asked for a level.
 */
enum class GymDifficulty(val id: String, val levelCap: Int? = null) {
    NORMAL("normal"),

    /** It is open with the 8 medals of the normal one */
    HARD("hard", levelCap = 50),
    ;

    companion object {
        fun of(id: String): GymDifficulty? = entries.firstOrNull { it.id == id }
    }
}

/**
 * What beating a leader meant. [medal] is the one just won and [opened] the one whose leaders can be fought
 * since then, both null when there is none; [allMedals] is true only on the win that completes them.
 */
data class GymWin(val firstWin: Boolean, val medal: Int?, val opened: Int?, val reward: GymReward, val allMedals: Boolean)

/** The ids of the leaders the user has beaten. Inside a transaction only. */
fun beatenLeaders(userId: Long, difficulty: GymDifficulty): Set<String> = GymWins
    .select(GymWins.leader)
    .where { (GymWins.userId eq userId) and (GymWins.difficulty eq difficulty.id) }
    .map { it[GymWins.leader] }
    .toSet()

/** Whether the user can play in that difficulty at all: the hard one asks for the medals of the normal one. Inside a transaction only. */
fun isOpen(userId: Long, difficulty: GymDifficulty, all: GymLeagues): Boolean = difficulty == GymDifficulty.NORMAL ||
    all[GymDifficulty.NORMAL].medals(beatenLeaders(userId, GymDifficulty.NORMAL)).size == MEDALS

/**
 * Notes down that the user has beaten [leader] and tells what it gives, which the caller pays in the same
 * transaction, the one that holds the user. Only the first time is there a row to add, so nothing is won twice.
 */
fun winGym(userId: Long, difficulty: GymDifficulty, gyms: Gyms, leader: GymLeader, now: Instant): GymWin {
    val before = gyms.medals(beatenLeaders(userId, difficulty))
    val firstWin = GymWins.insertIgnore {
        it[GymWins.userId] = userId
        it[GymWins.difficulty] = difficulty.id
        it[GymWins.leader] = leader.id
        it[wonAt] = now
    }.insertedCount > 0
    val medal = leader.medal.takeIf { it !in before }
    if (medal != null) giveCandies(userId, MEDAL_CANDIES)
    return GymWin(
        firstWin,
        medal,
        opened = medal?.plus(1)?.takeIf { it <= MEDALS },
        gyms.reward(leader, firstWin),
        allMedals = medal != null && before.size + 1 == MEDALS,
    )
}

/** The run a user is in the middle of: the [team] still theirs, whether a battle waits halfway and what stops the next one */
data class RunStanding(val run: LeagueRun, val team: List<PokemonCopy>, val battle: Boolean, val blocked: TeamProblem?)

/** The leaders a user has beaten, how many [times] the Champion and the [run] they are in, if any */
/** [boost] is what would multiply the reputation of a win now */
data class GymStanding(
    val beaten: Set<String>,
    val times: Int,
    val run: RunStanding?,
    val boost: ReputationBoost,
    /** The percentage of reputation of the Fame, on top of what [boost] gives */
    val fame: Int = 0,
)

/** How far each user is in the gyms and the league. */
class GymRepository(
    private val database: Database,
    private val gyms: GymLeagues,
    private val shiny: ShinyCatalog = ShinyCatalog.load(),
) {
    suspend fun standing(userId: Long, difficulty: GymDifficulty): GymStanding = withContext(Dispatchers.IO) {
        transaction(database) {
            val run = leagueRunOf(userId, difficulty, gyms[difficulty].league)?.let { run ->
                val owned = copiesWithIds(userId, run.copyIds)
                val battle = battleWaits(userId, BattleMode.LEAGUE, difficulty)
                // The one halfway goes on with the team as it was when it started
                val blocked = if (battle) null else teamProblem(run.copyIds, owned)
                RunStanding(run, owned.sortedBy { run.copyIds.indexOf(it.id) }, battle, blocked)
            }
            GymStanding(
                beatenLeaders(userId, difficulty),
                timesChampion(userId, difficulty),
                run,
                battleBoost(battleStreakOf(userId)),
                shiny.fameOf(userId),
            )
        }
    }
}
