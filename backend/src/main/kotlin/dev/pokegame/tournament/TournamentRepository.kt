package dev.pokegame.tournament

import dev.pokegame.battle.BattleMode
import dev.pokegame.battle.battleWaits
import dev.pokegame.database.InstantColumnType
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.items.ChosenRare
import dev.pokegame.items.giveMissingRare
import dev.pokegame.items.hasEveryRare
import dev.pokegame.reputation.battleBoost
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.earnedReputation
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.fameOf
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Instant
import kotlin.random.Random

private object TournamentRuns : Table("tournament_runs") {
    val userId = long("user_id")
    val state = text("state")
    val startedAt = registerColumn("started_at", InstantColumnType())
    override val primaryKey = PrimaryKey(userId)
}

private object TournamentWins : Table("tournament_wins") {
    val userId = long("user_id")
    val times = integer("times")
    override val primaryKey = PrimaryKey(userId)
}

/**
 * What ending a battle of the tournament meant. [money] is what the [round] paid, 0 when it was lost, and [earned] all
 * that the tournament has. [reputation] and [item] are only of who won all of it.
 */
data class TournamentEnd(
    val won: Boolean,
    val round: Int,
    val earned: Int,
    val bracket: List<List<BracketBattle>>,
    val money: Int = 0,
    val reputation: Int = 0,
    val item: ChosenRare? = null,
) {
    val champion: Boolean get() = won && round == ROUNDS
}

/** The one the user is in the middle of, if any. Inside a transaction only. */
fun tournamentRunOf(userId: Long): TournamentRun? = TournamentRuns.selectAll()
    .where { TournamentRuns.userId eq userId }
    .singleOrNull()
    ?.let { Json.decodeFromString<TournamentRun>(it[TournamentRuns.state]) }

/** Draws the tournament of a user who had none. Inside a transaction that holds the user only. */
fun startTournamentRun(userId: Long, tournament: Tournament, random: Random, now: Instant) {
    TournamentRuns.insert {
        it[TournamentRuns.userId] = userId
        it[state] = Json.encodeToString(tournament.draw(random))
        it[startedAt] = now
    }
}

/** Forgets the tournament of the user, if there was one. Inside a transaction only. */
fun dropTournamentRun(userId: Long) {
    TournamentRuns.deleteWhere { TournamentRuns.userId eq userId }
}

/** Loses the tournament the user is in; what the rounds won paid stays. Inside a transaction that holds the user only. */
fun loseTournament(userId: Long, run: TournamentRun): TournamentEnd {
    dropTournamentRun(userId)
    return TournamentEnd(won = false, run.round, run.earned, run.lostBracket())
}

/**
 * Notes down that the user has won the round and tells what it gives. The caller pays the money and the reputation in
 * the same transaction, the one that holds the user; the rare item of the final is given here.
 */
fun winRound(userId: Long, tournament: Tournament, run: TournamentRun, random: Random): TournamentEnd {
    val money = tournament.money(run.round)
    val next = run.won(money, random)
    val end = TournamentEnd(won = true, run.round, next.earned, next.bracket, money)
    if (!end.champion) {
        TournamentRuns.update({ TournamentRuns.userId eq userId }) { it[state] = Json.encodeToString(next) }
        return end
    }
    val prize = tournament.rewards.win
    val first = timesWon(userId) == 0
    if (first) {
        TournamentWins.insert {
            it[TournamentWins.userId] = userId
            it[times] = 1
        }
    } else {
        TournamentWins.update({ TournamentWins.userId eq userId }) { it[times] = TournamentWins.times + 1 }
    }
    dropTournamentRun(userId)
    return end.copy(
        reputation = prize.reputation(first),
        item = giveMissingRare(userId, prize.moneyWithoutRares.toLong(), random),
    )
}

private fun ChampionPrize.reputation(first: Boolean) = if (first) reputation else repeatReputation

private fun timesWon(userId: Long): Int = TournamentWins.select(TournamentWins.times)
    .where { TournamentWins.userId eq userId }
    .singleOrNull()
    ?.get(TournamentWins.times) ?: 0

/**
 * Where a user stands: the [medals] that open it, what winning it would give them now, with [everyRare] when there is
 * no item left for them, and the [run] they are in, with a [battle] halfway or not. [name] is theirs.
 */
data class TournamentStanding(
    val name: String,
    val medals: Int,
    val reputation: Int,
    val everyRare: Boolean,
    val run: TournamentRun?,
    val battle: Boolean,
)

/** How far each user is in the tournament. */
class TournamentRepository(
    private val database: Database,
    private val gyms: GymLeagues,
    private val tournament: Tournament,
    private val shiny: ShinyCatalog = ShinyCatalog.load(),
) {
    suspend fun standing(userId: Long): TournamentStanding = withContext(Dispatchers.IO) {
        transaction(database) {
            TournamentStanding(
                Users.select(Users.username).where { Users.id eq userId }.single()[Users.username],
                gyms[GymDifficulty.NORMAL].medals(beatenLeaders(userId, GymDifficulty.NORMAL)).size,
                // What winning it now would give, with the streak against trainers
                earnedReputation(
                    tournament.rewards.win.reputation(first = timesWon(userId) == 0),
                    battleBoost(battleStreakOf(userId)),
                    bonusPercent = shiny.fameOf(userId),
                ),
                hasEveryRare(userId),
                tournamentRunOf(userId),
                battleWaits(userId, BattleMode.TOURNAMENT, GymDifficulty.NORMAL),
            )
        }
    }
}
