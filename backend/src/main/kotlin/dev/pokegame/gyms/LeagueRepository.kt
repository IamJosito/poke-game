package dev.pokegame.gyms

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.database.InstantColumnType
import java.time.Instant
import kotlin.random.Random
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.update

private object LeagueRuns : Table("league_runs") {
    val userId = long("user_id")
    val difficulty = varchar("difficulty", 8)
    val rivals = varchar("rivals", 200)
    val copyIds = varchar("copy_ids", 160)
    val wins = integer("wins").default(0)
    val startedAt = registerColumn("started_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, difficulty)
}

private object LeagueWins : Table("league_wins") {
    val userId = long("user_id")
    val difficulty = varchar("difficulty", 8)
    val number = integer("number")
    val wonAt = registerColumn("won_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId, difficulty, number)
}

private object HallOfFame : Table("hall_of_fame") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val difficulty = varchar("difficulty", 8)
    val rivals = varchar("rivals", 200)
    val team = text("team")
    val enteredAt = registerColumn("entered_at", InstantColumnType())
    override val primaryKey = PrimaryKey(id)
}

/** The five battles a user is in the middle of: [wins] are those already won, so it is also who comes next */
data class LeagueRun(val rivals: List<LeagueRival>, val copyIds: List<Long>, val wins: Int)

/** A Pokémon as it was when it entered the Hall of Fame */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class HallPokemon(
    val pokemonId: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val nickname: String? = null,
    val level: Int,
    val shiny: Boolean,
)

/** What the Champion leaves: who was beaten and with whom */
data class HallEntry(val enteredAt: Instant, val rivals: List<LeagueRival>, val team: List<HallPokemon>)

/** What the trainer card tells of the Hall of Fame: when they first entered, as an ISO 8601 instant, and how many [times] */
@Serializable
data class HallOfFameResponse(val firstAt: String, val times: Int)

/**
 * What ending a battle of the league meant. [reward] and [firstWin], the first time that [number] is ever won, are
 * only there when it was [won]; [entry], when that was the last one, and [nextRivals], when it was lost.
 */
data class LeagueEnd(
    val number: Int,
    val won: Boolean,
    val firstWin: Boolean = false,
    val reward: GymReward? = null,
    val entry: HallEntry? = null,
    val nextRivals: List<LeagueRival>? = null,
)

/** Why the next battle cannot be fought with the copies chosen when entering */
enum class TeamProblem { COPY_GONE, COPY_WORKING, COPY_RESERVED, ITEM_REPEATED }

/**
 * What stops those [copyIds] from fighting, as far as the user still has them, [owned]; null when nothing does. The
 * rules are those of joining the team: those that are already in it fight as they do in the other modes.
 */
fun teamProblem(copyIds: List<Long>, owned: List<PokemonCopy>): TeamProblem? {
    val joining = owned.filter { it.teamSlot == null }
    val held = owned.mapNotNull { it.heldItem }
    return when {
        owned.size != copyIds.size -> TeamProblem.COPY_GONE
        joining.any { it.working } -> TeamProblem.COPY_WORKING
        joining.any { it.reserved } -> TeamProblem.COPY_RESERVED
        held.toSet().size != held.size -> TeamProblem.ITEM_REPEATED
        else -> null
    }
}

private fun List<LeagueRival>.saved() = joinToString(",") { it.key }

/** The one the user is in the middle of, if any. Inside a transaction only. */
fun leagueRunOf(userId: Long, difficulty: GymDifficulty, league: League): LeagueRun? = LeagueRuns.selectAll()
    .where { (LeagueRuns.userId eq userId) and (LeagueRuns.difficulty eq difficulty.id) }
    .singleOrNull()
    ?.let {
        LeagueRun(
            it[LeagueRuns.rivals].split(',').map(league::rival),
            it[LeagueRuns.copyIds].split(',').map(String::toLong),
            it[LeagueRuns.wins],
        )
    }

/** Draws the rivals of a user who had none. Inside a transaction that holds the user only. */
fun startLeagueRun(
    userId: Long,
    difficulty: GymDifficulty,
    league: League,
    copyIds: List<Long>,
    random: Random,
    now: Instant,
) {
    LeagueRuns.insert {
        it[LeagueRuns.userId] = userId
        it[LeagueRuns.difficulty] = difficulty.id
        it[rivals] = league.draw(random).saved()
        it[LeagueRuns.copyIds] = copyIds.joinToString(",")
        it[startedAt] = now
    }
}

/** Forgets the battles won. Without a [difficulty], those of all of them. Inside a transaction only. */
fun dropLeagueRun(userId: Long, difficulty: GymDifficulty? = null) {
    LeagueRuns.deleteWhere {
        val own = LeagueRuns.userId eq userId
        if (difficulty == null) own else own and (LeagueRuns.difficulty eq difficulty.id)
    }
}

/** Back to the first battle, against other rivals and with the same team. Inside a transaction that holds the user only. */
fun loseLeague(userId: Long, difficulty: GymDifficulty, league: League, number: Int, random: Random): LeagueEnd {
    val drawn = league.draw(random)
    LeagueRuns.update({ (LeagueRuns.userId eq userId) and (LeagueRuns.difficulty eq difficulty.id) }) {
        it[rivals] = drawn.saved()
        it[wins] = 0
    }
    return LeagueEnd(number, won = false, nextRivals = drawn)
}

/**
 * Notes down that the user has won the battle [number] and tells what it gives, which the caller pays in the same
 * transaction, the one that holds the user. With the last one the [team] enters the Hall of Fame and the run is over.
 */
fun winLeague(
    userId: Long,
    difficulty: GymDifficulty,
    league: League,
    number: Int,
    team: List<HallPokemon>,
    now: Instant,
): LeagueEnd {
    val firstWin = LeagueWins.insertIgnore {
        it[LeagueWins.userId] = userId
        it[LeagueWins.difficulty] = difficulty.id
        it[LeagueWins.number] = number
        it[wonAt] = now
    }.insertedCount > 0
    val end = LeagueEnd(number, won = true, firstWin, league.reward(number, firstWin))
    if (number < LEAGUE_BATTLES) {
        LeagueRuns.update({ (LeagueRuns.userId eq userId) and (LeagueRuns.difficulty eq difficulty.id) }) { it[wins] = number }
        return end
    }
    val beaten = checkNotNull(leagueRunOf(userId, difficulty, league)) { "A battle outlived its league" }.rivals
    HallOfFame.insert {
        it[HallOfFame.userId] = userId
        it[HallOfFame.difficulty] = difficulty.id
        it[rivals] = beaten.saved()
        it[HallOfFame.team] = Json.encodeToString(team)
        it[enteredAt] = now
    }
    dropLeagueRun(userId, difficulty)
    return end.copy(entry = HallEntry(now, beaten, team))
}

/** How many times the user has beaten the Champion. Inside a transaction only. */
fun timesChampion(userId: Long, difficulty: GymDifficulty): Int = HallOfFame.select(HallOfFame.id)
    .where { (HallOfFame.userId eq userId) and (HallOfFame.difficulty eq difficulty.id) }
    .count()
    .toInt()

/** What the trainer card of the user tells of that difficulty; null until the first time. Inside a transaction only. */
fun hallOfFameOf(userId: Long, difficulty: GymDifficulty): HallOfFameResponse? {
    val entered = HallOfFame.select(HallOfFame.enteredAt)
        .where { (HallOfFame.userId eq userId) and (HallOfFame.difficulty eq difficulty.id) }
        .orderBy(HallOfFame.id to SortOrder.ASC)
        .map { it[HallOfFame.enteredAt] }
    return entered.firstOrNull()?.let { HallOfFameResponse(it.toString(), entered.size) }
}
