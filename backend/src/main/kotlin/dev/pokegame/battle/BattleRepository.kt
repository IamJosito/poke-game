package dev.pokegame.battle

import dev.pokegame.arcade.saveBattleRun
import dev.pokegame.camp.CampGrowth
import dev.pokegame.camp.trainCamp
import dev.pokegame.gift.giftDay
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.experienceUpgradesOf
import dev.pokegame.shinyshop.fameOf
import dev.pokegame.shinyshop.forgivenLossesOf
import dev.pokegame.shinyshop.streakBonusOf
import dev.pokegame.captures.KeptCatch
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.giveShed
import dev.pokegame.captures.holdAnother
import dev.pokegame.captures.keepCatch
import dev.pokegame.shinyshop.OLD_WHISTLE
import dev.pokegame.shinyshop.ShinyChain
import dev.pokegame.shinyshop.blowWhistle
import dev.pokegame.shinyshop.ETERNAL_BERRIES
import dev.pokegame.shinyshop.ballComesBack
import dev.pokegame.shinyshop.chainOf
import dev.pokegame.shinyshop.gentleHitFloor
import dev.pokegame.shinyshop.gentleHitOf
import dev.pokegame.shinyshop.putGentleHit
import dev.pokegame.shinyshop.hasShinyUpgrade
import dev.pokegame.shinyshop.whistlesLeft
import dev.pokegame.captures.meetWild
import dev.pokegame.captures.restoreBerry
import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.captures.spendBerry
import dev.pokegame.captures.teamCopies
import dev.pokegame.challenge.WEEKLY_CHALLENGE
import dev.pokegame.challenge.weeklyChallengeOf
import dev.pokegame.daycare.advanceDaycare
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeader
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.GymWin
import dev.pokegame.gyms.Gyms
import dev.pokegame.gyms.HallPokemon
import dev.pokegame.gyms.LeagueEnd
import dev.pokegame.gyms.LeagueRival
import dev.pokegame.gyms.MEDALS
import dev.pokegame.gyms.TeamProblem
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.gyms.dropLeagueRun
import dev.pokegame.gyms.isOpen
import dev.pokegame.gyms.leagueRunOf
import dev.pokegame.gyms.loseLeague
import dev.pokegame.gyms.startLeagueRun
import dev.pokegame.gyms.teamProblem
import dev.pokegame.gyms.winGym
import dev.pokegame.gyms.winLeague
import dev.pokegame.items.ItemGain
import dev.pokegame.items.enabledGlobalItems
import dev.pokegame.items.gainItem
import dev.pokegame.prices.PriceList
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.battleBoost
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.earnedReputation
import dev.pokegame.reputation.raiseBattleStreak
import dev.pokegame.reputation.reputationOf
import dev.pokegame.reputation.loseBattleStreak
import dev.pokegame.shop.Shop
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.tokens.TOKENS_PER_WEEKLY
import dev.pokegame.tokens.TOURNAMENT_SOURCE
import dev.pokegame.tokens.WeeklyMission
import dev.pokegame.tokens.claimTokens
import dev.pokegame.tokens.countMission
import dev.pokegame.tokens.settleTokens
import dev.pokegame.tokens.tokenWeek
import dev.pokegame.tournament.PLAYER
import dev.pokegame.tournament.Tournament
import dev.pokegame.tournament.TournamentEnd
import dev.pokegame.tournament.TournamentRun
import dev.pokegame.tournament.loseTournament
import dev.pokegame.tournament.startTournamentRun
import dev.pokegame.tournament.tournamentRunOf
import dev.pokegame.tournament.winRound
import dev.pokegame.users.Users
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.lockWallet
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.notInList
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import kotlin.random.Random

private object Battles : Table("battles") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val mode = varchar("mode", 10)
    val version = integer("version").default(1)
    val copyIds = varchar("copy_ids", 160)
    val state = text("state")
    val runWins = integer("run_wins").default(0)
    val difficulty = varchar("difficulty", 8).default(GymDifficulty.NORMAL.id)

    override val primaryKey = PrimaryKey(id)
}

/** Where a battle is played; [id] is how the API names it */
enum class BattleMode(val id: String) {
    STORY("story"),
    ARCADE("arcade"),

    /** Against a wild Pokémon that can be caught */
    WILD("wild"),

    /** Against a gym leader, with the Pokémon chosen for it. It waits apart from those of the other modes */
    GYM("gym"),

    /** One of the five against the Elite Four and the Champion, with the team chosen on entering. It waits apart too */
    LEAGUE("league"),

    /** One of the four of the tournament, with Pokémon that are lent. It waits apart as well */
    TOURNAMENT("tournament"),

    /** The weekly challenge: a gym leader with another team. It waits apart too */
    WEEKLY("weekly"),
    ;

    companion object {
        fun of(id: String): BattleMode? = entries.firstOrNull { it.id == id }
    }
}

/**
 * A saved battle. [streak] counts the story battles won in a row and [runWins] the arcade ones of
 * its series; each is 0 in the other modes.
 */
data class Battle(
    val id: Long,
    val mode: BattleMode,
    val version: Int,
    val state: BattleState,
    val streak: Int,
    val runWins: Int = 0,
    /** Where it is fought, if it is in a zone */
    val zone: BattleZone? = null,
    /** Who it is fought against, if it is in a gym */
    val leader: GymLeader? = null,
    /** The same in the league, where it is the battle [number] of the five */
    val leagueRival: LeagueRival? = null,
    val number: Int? = null,
    /** Which one of the tournament it is, if it is of it */
    val tournament: TournamentMatch? = null,
    /** The shiny chain of the user, only against a wild one with the upgrade that keeps it */
    val chain: ShinyChain? = null,
    /** Whether Gentle Hit is on, only against a wild one and with the upgrade */
    val gentleHit: Boolean? = null,
    /** The percentage of extra money that [streak] gives in a zone: once it is won, the one of the next battle */
    val streakBonus: Int = 0,
    /** Only of the one that has just started */
    val events: List<BattleEvent> = emptyList(),
)

/** What came of asking for a battle; unless it [Started] nothing has changed */
sealed interface StartResult {
    data class Started(val battle: Battle) : StartResult

    data object NoTeam : StartResult

    /** A species was asked for without the whistle, with it already used today, or one it cannot call there */
    data object NoWhistle : StartResult
    data object WhistleUsed : StartResult
    data object BadSpecies : StartResult

    /** The user has not reached the reputation the zone asks for */
    data object ZoneClosed : StartResult

    /** No Pokémon was chosen for the leader, or too many, or one twice, or one that is not of the user */
    data object BadTeam : StartResult

    /** Not all of the medals of the normal mode are won */
    data object HardClosed : StartResult

    /** No leader of the medal before has been beaten */
    data object MedalClosed : StartResult

    /** One of those chosen does not reach the level the leader asks for */
    data object LevelTooLow : StartResult

    /** One of those chosen is on the farm, so it could not join the team either */
    data object CopyWorking : StartResult

    /** The same with one that waits for the answer of a friend or fights one */
    data object CopyReserved : StartResult

    /** Two of those chosen hold the same item, which no team can */
    data object ItemRepeated : StartResult

    /** One of those chosen for the league is no longer of the user */
    data object CopyGone : StartResult

    /** Not all of the medals are won */
    data object LeagueClosed : StartResult

    /** The user is already in the middle of the league, with its team */
    data object LeagueRunning : StartResult

    /** The user has not entered the league */
    data object NoRun : StartResult

    /** Not all of the medals are won */
    data object TournamentClosed : StartResult

    /** The user is already in the middle of a tournament */
    data object TournamentRunning : StartResult

    /** The user is in no tournament */
    data object NoTournament : StartResult

    /** The user has not bought the upgrade of the weekly challenge */
    data object ChallengeLocked : StartResult

    /** The challenge of this week is already won */
    data object ChallengeWon : StartResult
}

private fun TeamProblem.toResult(): StartResult = when (this) {
    TeamProblem.COPY_GONE -> StartResult.CopyGone
    TeamProblem.COPY_WORKING -> StartResult.CopyWorking
    TeamProblem.COPY_RESERVED -> StartResult.CopyReserved
    TeamProblem.ITEM_REPEATED -> StartResult.ItemRepeated
}

/** The member of the team at [index] ate a [berry]: [left] in the bag, and whether it now [holds] another one */
data class EatenBerry(val index: Int, val berry: String, val left: Int, val holds: Boolean, val returned: Boolean = false)

/** What the member of the team at [index] took from a wild Pokémon: [money] is what it paid, if it was a repeated one */
data class WonItem(val index: Int, val itemId: String, val money: Long?)

/** What beating a gym leader gave: the [money] and the item paid, which are not those of the table if something changed them */
data class LeaderWin(val win: GymWin, val money: Int, val item: ItemGain?)

/** The same with a battle of the league, won or lost; [money] is null when it was lost */
data class LeagueResult(val end: LeagueEnd, val money: Int? = null, val item: ItemGain? = null)

/** What giving up a battle leaves: the [berries] eaten in it and, if it was of the league or of the tournament, how that is left */
data class Abandoned(
    val berries: List<EatenBerry>,
    val league: LeagueResult? = null,
    val tournament: TournamentEnd? = null,
    /** Of which league it was */
    val difficulty: GymDifficulty = GymDifficulty.NORMAL,
    /** It was of a trainer, and the Protected streak has kept the streak */
    val streakProtected: Boolean = false,
)

/** What happened when a turn was asked for */
sealed interface PlayResult {
    /** [balance], [reputation], [berries], [items] and [rare] are only there once the battle is over */
    data class Played(
        val battle: Battle,
        val events: List<BattleEvent>,
        val balance: Money? = null,
        val reputation: ReputationState? = null,
        val berries: List<EatenBerry>? = null,
        val items: List<WonItem>? = null,
        /** Only when it was won and [givesRares] */
        val rare: RareWin? = null,
        /** Only when the wild Pokémon was caught */
        val caught: KeptCatch? = null,
        /** Only when a gym leader was beaten */
        val gym: LeaderWin? = null,
        /** Only of a battle of the league, however it ended */
        val league: LeagueResult? = null,
        /** The same of the tournament */
        val tournament: TournamentEnd? = null,
        /** Only when it gave reputation, but for that of a capture */
        val boost: ReputationBoost? = null,
        /** What those of the Camp got, once the battle is over */
        val camp: List<CampGrowth> = emptyList(),
        /** It was lost against a trainer, and the Protected streak has kept the streak */
        val streakProtected: Boolean = false,
    ) : PlayResult

    data object NotFound : PlayResult
    data object Ended : PlayResult
    data object Stale : PlayResult
    data object Invalid : PlayResult

    /** The user has none of the ball to throw */
    data object NoBall : PlayResult
}

/** A copy as it goes into a battle, with the item it holds */
internal fun PokemonCopy.toBattle() =
    NewPokemon(pokemonId, shiny, level, nature, ability, gender, moves, experience, nickname, statPoints, heldItem)

/** The team of the user, ready for a battle; empty when they have none. Inside a transaction only. */
fun battleTeam(userId: Long): List<NewPokemon> = teamCopies(userId).map { it.toBattle() }

/** Forgets every battle of the user, without saving anything of it. Inside a transaction only. */
fun dropBattle(userId: Long) {
    Battles.deleteWhere { Battles.userId eq userId }
}

/** Whether the user has a battle of that [mode] and [difficulty] halfway. Inside a transaction only. */
fun battleWaits(userId: Long, mode: BattleMode, difficulty: GymDifficulty): Boolean = Battles.select(Battles.state)
    .where { (Battles.userId eq userId) and (Battles.mode eq mode.id) and (Battles.difficulty eq difficulty.id) }
    .any { Json.decodeFromString<BattleState>(it[Battles.state]).phase != Phase.ENDED }

/** The copies of the user that are in a battle halfway, of any mode. Inside a transaction only. */
fun copiesInBattle(userId: Long): Set<Long> = Battles.select(Battles.copyIds, Battles.state)
    .where { Battles.userId eq userId }
    .filter { Json.decodeFromString<BattleState>(it[Battles.state]).phase != Phase.ENDED }
    .flatMapTo(mutableSetOf()) { row -> row[Battles.copyIds].split(',').mapNotNull(String::toLongOrNull) }

/** Keeps the battle of each user and saves what it gave once it is over */
/** The modes whose battles are against a trainer: those of the arcade and of a wild Pokémon are not */
private val TRAINER_BATTLES =
    setOf(BattleMode.STORY, BattleMode.GYM, BattleMode.LEAGUE, BattleMode.TOURNAMENT, BattleMode.WEEKLY)

class BattleRepository(
    private val database: Database,
    private val zones: BattleZones,
    private val gyms: GymLeagues,
    private val tournament: Tournament,
    private val random: Random = Random.Default,
    private val clock: Clock = Clock.systemUTC(),
    private val shop: ShinyCatalog = ShinyCatalog.load(),
) {
    /**
     * Starts a battle with the team of the user, in the place of the one they had; leaving a story
     * one halfway loses the streak, and the berries eaten in either are replaced first. In a [zone],
     * which the arcade has none of, the rival is one of those there. The one against a gym leader is
     * started by [startGym], and stays as it was.
     */
    suspend fun start(userId: Long, mode: BattleMode, zone: BattleZone? = null, species: Int? = null): StartResult = query {
        lock(userId)
        // Both are known before touching anything of the battle there was
        if (teamCopies(userId).isEmpty()) {
            return@query StartResult.NoTeam
        }
        if (zone != null && !zone.isOpenFor(userId)) {
            return@query StartResult.ZoneClosed
        }
        if (species != null) {
            val refused = whistleRefusal(userId, mode, zone, species)
            if (refused != null) return@query refused
        }
        val before = battleOf(userId, mode)
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        val copies = teamCopies(userId)
        if (before != null && before[Battles.mode] == BattleMode.STORY.id && before.state().phase != Phase.ENDED) {
            loseStreak(userId)
        }

        val team = copies.map { it.toBattle() }
        // A series goes on only from an arcade battle that was won; any other way out ends it
        var runWins = 0
        if (before != null && before[Battles.mode] == BattleMode.ARCADE.id) {
            val won = before.state().outcome == Outcome.WON
            if (mode == BattleMode.ARCADE && won) {
                runWins = before[Battles.runWins]
            } else {
                saveBattleRun(userId, before[Battles.runWins])
            }
        }
        val streak = streakOf(userId, mode)
        val now = clock.instant()
        if (species != null) blowWhistle(userId, now)
        val rival = when {
            zone != null && mode == BattleMode.WILD ->
                zoneWild(zone, zones.hasLegendaries(zone), random, species) { level, place ->
                    meetWild(userId, now, random, level, place, shop, species)
                }
            zone != null -> zoneTrainer(zone, team, shop.streakBonusOf(userId, zones.streak).of(streak), random)
            mode == BattleMode.WILD -> wildRival(team, random) { level -> meetWild(userId, now, random, level, shop = shop) }
            else -> rivalFor(mode, team, reputationOf(userId).level, streak, random)
        }
        val rules = rulesFor(userId, rival)
        val (started, events) = BattleEngine.start(team, rival.team, rules, random)
        val state = held(userId, started)
        val id = replace(before, userId, mode, copies.map { it.id }, state, runWins)
        StartResult.Started(battle(id, mode, 1, state, streak, runWins, userId).copy(events = events))
    }

    /** Why the whistle cannot call that species there, or null when it can */
    private fun whistleRefusal(userId: Long, mode: BattleMode, zone: BattleZone?, species: Int): StartResult? = when {
        !hasShinyUpgrade(userId, OLD_WHISTLE) -> StartResult.NoWhistle
        shop.whistlesLeft(userId, clock.instant()) == 0 -> StartResult.WhistleUsed
        mode != BattleMode.WILD || zone == null || species !in whistleChoices(userId, zone) -> StartResult.BadSpecies
        else -> null
    }

    /**
     * Starts a battle against [leader] with those copies, of the team or of the Boxes and in that order, in
     * the place of the one there was against a leader of that [difficulty]. The team, the battles of the other modes
     * and their streaks stay as they were.
     */
    suspend fun startGym(
        userId: Long,
        leader: GymLeader,
        copyIds: List<Long>,
        difficulty: GymDifficulty = GymDifficulty.NORMAL,
    ): StartResult = query {
        lock(userId)
        val refused = refusal(userId, copyIds, gyms[difficulty].requiredLevel(leader)) {
            when {
                !isOpen(userId, difficulty, gyms) -> StartResult.HardClosed
                !Gyms.isOpen(leader.medal, medalsOf(userId, difficulty)) -> StartResult.MedalClosed
                else -> null
            }
        }
        if (refused != null) {
            return@query refused
        }
        val before = battleOf(userId, BattleMode.GYM, difficulty)
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        fight(userId, BattleMode.GYM, copyIds, leaderRival(leader, random, difficulty), before)
    }

    /**
     * Starts the weekly challenge with those copies, as [startGym] does with a leader, in the place of the one there
     * was. Any level will do.
     */
    suspend fun startWeekly(userId: Long, copyIds: List<Long>): StartResult = query {
        lock(userId)
        val challenge = weeklyChallengeOf(userId, gyms[GymDifficulty.NORMAL], clock.instant(), random)
            ?: return@query StartResult.ChallengeLocked
        val refused = refusal(userId, copyIds, level = 1) { StartResult.ChallengeWon.takeIf { challenge.won } }
        if (refused != null) {
            return@query refused
        }
        val before = battleOf(userId, BattleMode.WEEKLY)
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        fight(userId, BattleMode.WEEKLY, copyIds, challengeRival(challenge), before)
    }

    /**
     * Enters the league with those copies, which fight its five battles, and draws the rivals. Answers why it could
     * not be done, or null once it is.
     */
    suspend fun enterLeague(
        userId: Long,
        copyIds: List<Long>,
        difficulty: GymDifficulty = GymDifficulty.NORMAL,
    ): StartResult? = query {
        lock(userId)
        val league = gyms[difficulty].league
        val refused = refusal(userId, copyIds, league.requiredLevel) {
            when {
                !isOpen(userId, difficulty, gyms) -> StartResult.HardClosed
                medalsOf(userId, difficulty).size < MEDALS -> StartResult.LeagueClosed
                leagueRunOf(userId, difficulty, league) != null -> StartResult.LeagueRunning
                else -> null
            }
        }
        if (refused == null) {
            startLeagueRun(userId, difficulty, league, copyIds, random, clock.instant())
        }
        refused
    }

    /**
     * Starts the next battle of the league, or answers the one there is halfway as it is: starting it again would be
     * a way out of losing it.
     */
    suspend fun startLeague(userId: Long, difficulty: GymDifficulty = GymDifficulty.NORMAL): StartResult = query {
        lock(userId)
        val run = leagueRunOf(userId, difficulty, gyms[difficulty].league) ?: return@query StartResult.NoRun
        val before = battleOf(userId, BattleMode.LEAGUE, difficulty)
        waiting(before, BattleMode.LEAGUE)?.let { return@query it }
        teamProblem(run.copyIds, copiesWithIds(userId, run.copyIds))?.let { return@query it.toResult() }
        val rival = leagueRival(run.rivals[run.wins], run.wins + 1, random, difficulty)
        fight(userId, BattleMode.LEAGUE, run.copyIds, rival, before)
    }

    /** The battle [before] as it is, if it is halfway: only that of the league and of the tournament are gone on with this way */
    private fun waiting(before: ResultRow?, mode: BattleMode): StartResult.Started? {
        val state = before?.state()?.takeIf { it.phase != Phase.ENDED } ?: return null
        return StartResult.Started(battle(before[Battles.id], mode, before[Battles.version], state, 0, 0))
    }

    /** Leaves the league, with what was won in it so far and the battle there was halfway. Null when the user was not in it */
    suspend fun leaveLeague(userId: Long, difficulty: GymDifficulty = GymDifficulty.NORMAL): List<EatenBerry>? = query {
        lock(userId)
        leagueRunOf(userId, difficulty, gyms[difficulty].league) ?: return@query null
        val battle = battleOf(userId, BattleMode.LEAGUE, difficulty)
        dropLeagueRun(userId, difficulty)
        if (battle == null) return@query emptyList()
        Battles.deleteWhere { Battles.id eq battle[Battles.id] }
        if (battle.state().phase == Phase.ENDED) emptyList() else replaceBerries(userId, battle.copyIds(), battle.state())
    }

    /** Draws a tournament for the user. Answers why it could not be done, or null once it is. */
    suspend fun enterTournament(userId: Long): StartResult? = query {
        lock(userId)
        when {
            medalsOf(userId, GymDifficulty.NORMAL).size < MEDALS -> StartResult.TournamentClosed
            tournamentRunOf(userId) != null -> StartResult.TournamentRunning
            else -> {
                startTournamentRun(userId, tournament, random, clock.instant())
                null
            }
        }
    }

    /**
     * Starts the battle of the round, with the Pokémon lent as they were at first, or answers the one there is
     * halfway, as [startLeague] does.
     */
    suspend fun startTournament(userId: Long): StartResult = query {
        lock(userId)
        val run = tournamentRunOf(userId) ?: return@query StartResult.NoTournament
        val before = battleOf(userId, BattleMode.TOURNAMENT)
        waiting(before, BattleMode.TOURNAMENT)
            ?: fight(userId, BattleMode.TOURNAMENT, emptyList(), run.entrants[PLAYER].team, tournamentRival(run), before)
    }

    /** Leaves the tournament, which is losing it, and the battle there was halfway. Null when the user was in none */
    suspend fun leaveTournament(userId: Long): TournamentEnd? = query {
        lock(userId)
        val run = tournamentRunOf(userId) ?: return@query null
        Battles.deleteWhere { (Battles.userId eq userId) and (Battles.mode eq BattleMode.TOURNAMENT.id) }
        loseTournament(userId, run)
    }

    private fun medalsOf(userId: Long, difficulty: GymDifficulty): Set<Int> =
        gyms[difficulty].medals(beatenLeaders(userId, difficulty))

    /**
     * Why those copies, of the team or of the Boxes, cannot fight who asks for that [level], if they cannot. What is
     * [closed] goes after what no request should ask for and before how they are.
     */
    private fun refusal(userId: Long, copyIds: List<Long>, level: Int, closed: () -> StartResult?): StartResult? {
        if (copyIds.size !in 1..BattleConfig.TEAM_SIZE || copyIds.toSet().size != copyIds.size) {
            return StartResult.BadTeam
        }
        val owned = copiesWithIds(userId, copyIds)
        if (owned.size != copyIds.size) {
            return StartResult.BadTeam
        }
        closed()?.let { return it }
        if (owned.any { it.level < level }) {
            return StartResult.LevelTooLow
        }
        return teamProblem(copyIds, owned)?.toResult()
    }

    /** Starts the battle of those copies, in that order, in the place of the one there was [before] */
    private fun fight(
        userId: Long,
        mode: BattleMode,
        copyIds: List<Long>,
        rival: Rival,
        before: ResultRow?,
    ): StartResult.Started {
        // Read now, as they may have just had a berry back
        val byId = copiesWithIds(userId, copyIds).associateBy { it.id }
        return fight(userId, mode, copyIds, copyIds.map { byId.getValue(it).toBattle() }, rival, before)
    }

    /** The same with a [team] already read, which is of no copies when it is lent */
    private fun fight(
        userId: Long,
        mode: BattleMode,
        copyIds: List<Long>,
        team: List<NewPokemon>,
        rival: Rival,
        before: ResultRow?,
    ): StartResult.Started {
        val rules = rulesFor(userId, rival)
        val (state, events) = BattleEngine.start(team, rival.team, rules, random)
        val id = replace(before, userId, mode, copyIds, state)
        return StartResult.Started(battle(id, mode, 1, state, 0, 0).copy(events = events))
    }

    /**
     * The battle the user has, over or not, which one of [mode] takes the place of: those of a gym, of the league and
     * of the tournament wait apart, and so do those of each [difficulty]
     */
    private fun battleOf(
        userId: Long,
        mode: BattleMode,
        difficulty: GymDifficulty = GymDifficulty.NORMAL,
    ): ResultRow? = Battles.selectAll()
        .where {
            val apart =
                listOf(BattleMode.GYM.id, BattleMode.LEAGUE.id, BattleMode.TOURNAMENT.id, BattleMode.WEEKLY.id)
            (Battles.userId eq userId) and (Battles.difficulty eq difficulty.id) and
                (if (mode.id in apart) Battles.mode eq mode.id else Battles.mode notInList apart)
        }
        .singleOrNull()

    /** Saves a battle that starts in the place of the one there was [before], and answers its id */
    private fun replace(
        before: ResultRow?,
        userId: Long,
        mode: BattleMode,
        copyIds: List<Long>,
        state: BattleState,
        runWins: Int = 0,
    ): Long {
        if (before != null) Battles.deleteWhere { Battles.id eq before[Battles.id] }
        return Battles.insert {
            it[Battles.userId] = userId
            it[Battles.mode] = mode.id
            it[Battles.copyIds] = copyIds.joinToString(",")
            it[Battles.state] = Json.encodeToString(state)
            it[Battles.runWins] = runWins
            it[difficulty] = state.rules.gymDifficulty.id
        }[Battles.id]
    }

    /** The battle of that mode and difficulty the user has not finished, to go on with it; null when there is none */
    suspend fun current(
        userId: Long,
        mode: BattleMode,
        difficulty: GymDifficulty = GymDifficulty.NORMAL,
    ): Battle? = query {
        val row = Battles.selectAll()
            .where {
                (Battles.userId eq userId) and (Battles.mode eq mode.id) and (Battles.difficulty eq difficulty.id)
            }
            .singleOrNull() ?: return@query null
        val state = row.state().takeIf { it.phase != Phase.ENDED } ?: return@query null
        battle(row[Battles.id], mode, row[Battles.version], state, streakOf(userId, mode), row[Battles.runWins], userId)
    }

    /**
     * Gives up that battle, which saves nothing of it: a story one ends the streak and an arcade
     * one the series, which is then ranked; one of the league goes back to the first, as losing it, and one of
     * the tournament ends it. The berries eaten in it are gone, and replaced as in any other ending. One that is
     * over is left as it is. Null when the user has no such battle.
     */
    suspend fun abandon(userId: Long, battleId: Long): Abandoned? = query {
        lock(userId)
        val row = Battles.selectAll()
            .where { (Battles.id eq battleId) and (Battles.userId eq userId) }
            .forUpdate()
            .singleOrNull() ?: return@query null
        val state = row.state()
        if (state.phase == Phase.ENDED) {
            Abandoned(emptyList())
        } else {
            var protected = false
            when (row[Battles.mode]) {
                BattleMode.STORY.id -> protected = loseStreak(userId)
                BattleMode.ARCADE.id -> saveBattleRun(userId, row[Battles.runWins])
            }
            Battles.deleteWhere { Battles.id eq battleId }
            Abandoned(
                replaceBerries(userId, row.copyIds(), state),
                state.rules.league?.let { LeagueResult(lose(userId, it, state.rules.gymDifficulty)) },
                state.rules.tournament?.let { loseTournament(userId, runOf(userId)) },
                state.rules.gymDifficulty,
                protected,
            )
        }
    }

    /**
     * Plays [action] on that battle, which must be at [version]. A ball thrown is spent, whatever comes of
     * it, and with a catch the copy is kept and paid as any other capture. The berries eaten in it are gone
     * at once, and back as soon as they are had back. When it ends, the experience, levels and
     * evolutions of the team, the money, the reputation, the rare items and the streak are saved in the same
     * transaction, with what was taken from a wild Pokémon, paid at the [prices] of now when the
     * user already has it. Beating a gym leader or a rival of the league pays by its own table, and is noted
     * down there too, so the first win is only paid once; losing in the league goes back to its first battle. The tournament also pays
     * by its own table, and losing ends it; nothing of its team is saved, as it is lent.
     */
    suspend fun play(
        userId: Long,
        battleId: Long,
        version: Int,
        action: Action,
        prices: PriceList,
    ): PlayResult = query {
        lock(userId)
        val row = Battles.selectAll()
            .where { (Battles.id eq battleId) and (Battles.userId eq userId) }
            .forUpdate()
            .singleOrNull() ?: return@query PlayResult.NotFound
        val state = row.state()
        if (state.phase == Phase.ENDED) {
            return@query PlayResult.Ended
        }
        if (row[Battles.version] != version) {
            return@query PlayResult.Stale
        }
        val played = turn(held(userId, state), action) ?: return@query PlayResult.Invalid
        var ballBack = false
        if (action is Action.ThrowBall) {
            val left = Shop.throwBall(itemsOf(userId), action.ball) ?: return@query PlayResult.NoBall
            ballBack = played.state.outcome != Outcome.CAUGHT && shop.ballComesBack(userId, random)
            if (!ballBack) setItem(userId, action.ball, left.getValue(action.ball))
        }
        val result = played.copy(state = settleBerries(userId, row.copyIds(), played.state))

        val mode = checkNotNull(BattleMode.of(row[Battles.mode]))
        var runWins = row[Battles.runWins]
        val ended = result.state.phase == Phase.ENDED
        if (ended && mode == BattleMode.ARCADE && result.state.outcome == Outcome.WON) {
            runWins++
        }
        Battles.update({ Battles.id eq battleId }) {
            it[Battles.version] = version + 1
            it[Battles.state] = Json.encodeToString(result.state)
            it[Battles.runWins] = runWins
        }
        var balance: Money? = null
        var reputation: ReputationState? = null
        var berries: List<EatenBerry>? = null
        var items: List<WonItem>? = null
        var rare: RareWin? = null
        var caught: KeptCatch? = null
        var gym: LeaderWin? = null
        var league: LeagueResult? = null
        var cup: TournamentEnd? = null
        var boost: ReputationBoost? = null
        var camp: List<CampGrowth> = emptyList()
        var protected = false
        var events = result.events
        if (ballBack) {
            events = events.map { if (it is BattleEvent.BallThrown) it.copy(returned = true) else it }
        }
        if (result.state.phase == Phase.ENDED) {
            val evolved = saveTeam(userId, row.copyIds(), result)
            val lost = result.state.outcome == Outcome.LOST
            camp = shop.trainCamp(userId, result.state, SideId.PLAYER, row.copyIds(), lost, random, clock.instant())
            berries = replaceBerries(userId, row.copyIds(), result.state)
            items = result.state.spoils().map { (index, item) ->
                WonItem(index, item, gainItem(userId, item, prices).money)
            }
            if (result.state.outcome == Outcome.WON && result.state.rules.givesRares) {
                rare = winRare(userId, prices, random)
            }
            val difficulty = result.state.rules.gymDifficulty
            val leader = result.state.rules.leader?.let(gyms[difficulty]::leader)
            val week = result.state.rules.weekly
            if (leader != null && week != null && result.state.outcome == Outcome.WON) {
                // Neither a medal nor a win over that leader: it pays as beating them again, and the token of its week
                claimTokens(userId, WEEKLY_CHALLENGE, week, TOKENS_PER_WEEKLY, clock.instant())
                val reward = gyms[difficulty].reward(leader, firstWin = false)
                val paid = leaderRewards(result.state, reward)
                events = events.map { if (it is BattleEvent.Rewards) paid else it }
                gym = LeaderWin(GymWin(false, medal = null, opened = null, reward, allMedals = false), paid.money, null)
            }
            if (leader != null && week == null && result.state.outcome == Outcome.WON) {
                val win = winGym(userId, difficulty, gyms[difficulty], leader, clock.instant())
                val paid = leaderRewards(result.state, win.reward)
                events = events.map { if (it is BattleEvent.Rewards) paid else it }
                gym = LeaderWin(win, paid.money, win.reward.itemId?.let { gainItem(userId, it, prices) })
            }
            val match = result.state.rules.league
            if (match != null) {
                league = endLeague(userId, match, result.state, prices)
                league.end.reward?.let {
                    val paid = leaderRewards(result.state, it)
                    events = events.map { event -> if (event is BattleEvent.Rewards) paid else event }
                }
            }
            if (result.state.rules.tournament != null) {
                val run = runOf(userId)
                val won = result.state.outcome == Outcome.WON
                cup = if (won) winRound(userId, tournament, run, random) else loseTournament(userId, run)
                val paid = BattleEvent.Rewards(cup.reputation, cup.money)
                events = events.map { if (it is BattleEvent.Rewards) paid else it }
            }
            if (result.state.outcome == Outcome.WON || result.state.outcome == Outcome.CAUGHT) advanceDaycare(userId, random, shop)
            // The streak counts with this win, which only the story battles add to
            val streak = if (mode != BattleMode.STORY) {
                battleStreakOf(userId)
            } else if (result.state.outcome == Outcome.WON) {
                raiseBattleStreak(userId)
            } else {
                protected = loseStreak(userId)
                battleStreakOf(userId)
            }
            var rewards = events.filterIsInstance<BattleEvent.Rewards>().singleOrNull()
            if (rewards != null) {
                val earnedBoost = when (mode) {
                    // A battle of the arcade counts the wins of its series
                    BattleMode.ARCADE -> battleBoost(runWins, raised = true)
                    else -> battleBoost(streak, raised = mode == BattleMode.STORY)
                }
                // The gyms, the league and the tournament pay by their tables, and the rest by the formula
                val (points, divisor) = if (gym != null || league != null || cup != null) {
                    rewards.reputation to 1
                } else {
                    reputationBase(result.state)
                }
                val fame = shop.fameOf(userId)
                val earned = rewards.copy(reputation = earnedReputation(points, earnedBoost, divisor, fame))
                events = events.map { if (it is BattleEvent.Rewards) earned else it }
                rewards = earned
                if (earned.reputation > 0) boost = earnedBoost
                gym = gym?.let { it.copy(win = it.win.copy(reward = it.win.reward.copy(reputation = earned.reputation))) }
                league = league?.let { result ->
                    val end = result.end
                    result.copy(end = end.copy(reward = end.reward?.copy(reputation = earned.reputation)))
                }
            }
            if (result.state.outcome == Outcome.CAUGHT) {
                val ranked = checkNotNull(result.state.rules.catching).ranked
                val wild = result.state.rival.current.pokemon
                val ball = (action as? Action.ThrowBall)?.ball
                caught = keepCatch(
                    userId, wild, ranked, result.state.itemOfCaught(), prices, clock.instant(), ball, shop.fameOf(userId),
                )
            }
            // After the one that was caught, which goes first if there is room for one only
            events = events.map {
                if (it is BattleEvent.Evolved && it in evolved) it.copy(shed = giveShed(userId, row.copyIds()[it.index], it.from)) else it
            }
            if (result.state.outcome == Outcome.WON && mode in TRAINER_BATTLES) {
                countMission(userId, WeeklyMission.TRAINER_WINS, clock.instant())
            }
            if (cup?.champion == true) {
                val week = tokenWeek(clock.instant())
                claimTokens(userId, TOURNAMENT_SOURCE, week, TOKENS_PER_WEEKLY, clock.instant())
            }
            settleTokens(userId, gyms, clock.instant())
            balance = addToWallet(userId, Money(rewards?.money?.toLong() ?: 0))
            reputation = rewards?.let { awardReputation(userId, it.reputation) } ?: reputationOf(userId)
            // Losing or fleeing ends the series, which is then ranked
            if (mode == BattleMode.ARCADE && result.state.outcome != Outcome.WON) {
                saveBattleRun(userId, runWins)
            }
        }
        val battle = battle(battleId, mode, version + 1, result.state, streakOf(userId, mode), runWins, userId)
        PlayResult.Played(battle, events, balance, reputation, berries, items, rare, caught, gym, league, cup, boost, camp, protected)
    }

    /** Those of the rival, with what [userId] takes into it: their global items and upgrades */
    private fun rulesFor(userId: Long, rival: Rival): BattleRules = rival.rules
        .withGlobalItems(enabledGlobalItems(userId))
        .withUpgrades(shop.experienceUpgradesOf(userId))

    /** A battle against a trainer is lost; true when the Protected streak keeps the streak as it was */
    private fun loseStreak(userId: Long): Boolean =
        loseBattleStreak(userId, giftDay(clock.instant()), shop.forgivenLossesOf(userId))

    /** The tournament of a battle that is of one */
    private fun runOf(userId: Long): TournamentRun =
        checkNotNull(tournamentRunOf(userId)) { "A battle outlived its tournament" }

    /** What the league gives for a battle that has just ended, but for the money and the reputation, which are paid with the rest */
    private fun endLeague(userId: Long, match: LeagueMatch, last: BattleState, prices: PriceList): LeagueResult {
        val difficulty = last.rules.gymDifficulty
        if (last.outcome != Outcome.WON) {
            return LeagueResult(lose(userId, match, difficulty))
        }
        val team = last.player.members
            .map { HallPokemon(it.pokemon.pokemonId, it.pokemon.nickname, it.progress.level, it.pokemon.shiny) }
        val end = winLeague(userId, difficulty, gyms[difficulty].league, match.number, team, clock.instant())
        val reward = checkNotNull(end.reward)
        return LeagueResult(end, leaderRewards(last, reward).money, reward.itemId?.let { gainItem(userId, it, prices) })
    }

    private fun lose(userId: Long, match: LeagueMatch, difficulty: GymDifficulty): LeagueEnd =
        loseLeague(userId, difficulty, gyms[difficulty].league, match.number, random)

    /** With what its zone adds, which is kept in its rules */
    private fun battle(
        id: Long,
        mode: BattleMode,
        version: Int,
        state: BattleState,
        streak: Int,
        runWins: Int,
        userId: Long? = null,
    ): Battle {
        val zone = state.rules.zone?.let(zones::zone)
        val bonus = userId?.let { shop.streakBonusOf(it, zones.streak) } ?: zones.streak
        val streakBonus = if (zone == null) 0 else bonus.of(streak)
        val match = state.rules.league
        val own = gyms[state.rules.gymDifficulty]
        return Battle(
            id,
            mode,
            version,
            state,
            streak,
            runWins,
            zone,
            state.rules.leader?.let(own::leader),
            match?.rival?.let(own.league::rival),
            match?.number,
            state.rules.tournament,
            userId?.takeIf { mode == BattleMode.WILD }?.let(shop::chainOf),
            userId?.takeIf { holdsBack(state) }?.let(::gentleHitOf),
            streakBonus,
        )
    }

    /**
     * Turns the switch of Gentle Hit on or off, which the battle there is takes from its next turn. False without
     * the upgrade.
     */
    suspend fun setGentleHit(userId: Long, on: Boolean): Boolean = query {
        lock(userId)
        if (gentleHitOf(userId) == null) return@query false
        putGentleHit(userId, on)
        true
    }

    /** Whether Gentle Hit has anything to do in that battle: only where the wild one can be caught */
    private fun holdsBack(state: BattleState) =
        state.rules.opponent == OpponentKind.WILD && state.rules.catching != null

    /** [state] as the switch of the user is now */
    private fun held(userId: Long, state: BattleState): BattleState {
        val on = holdsBack(state) && gentleHitOf(userId) == true
        return state.copy(rivalFloor = if (on) shop.gentleHitFloor else 0)
    }

    /** The rare item to choose, if there is one pending, and how far the next one is */
    suspend fun rare(userId: Long): RareStanding = query {
        lock(userId)
        rareStanding(userId, random)
    }

    /**
     * Gives the pending rare item [itemId], one of its options, once however many requests ask for it.
     * With every rare item already owned there are no options, so [itemId] is null and it pays money.
     */
    suspend fun chooseRare(userId: Long, itemId: String?, prices: PriceList): Pair<ChooseBattleRareResult, Money> = query {
        lock(userId)
        chooseRare(userId, itemId, prices, random) to lockWallet(userId)
    }

    /** The turn, or the replacement of a fainted Pokémon; null when the action is not allowed */
    private fun turn(state: BattleState, action: Action): TurnResult? = try {
        if (state.phase == Phase.REPLACING) {
            (action as? Action.Switch)?.let { BattleEngine.replace(state, it.index, random) }
        } else {
            BattleEngine.playTurn(state, action, BattleAi.action(state, random), random) { BattleAi.action(it, random) }
        }
    } catch (_: IllegalArgumentException) {
        null
    }

    /** Evolving only happens on the last turn, so only then may the ability have changed. Answers the evolutions that were kept */
    private fun saveTeam(userId: Long, copyIds: List<Long>, last: TurnResult): List<BattleEvent.Evolved> {
        val evolved = last.events.filterIsInstance<BattleEvent.Evolved>()
            .filter { it.side == SideId.PLAYER }
            .associateBy { it.index }
        return copyIds.zip(last.state.player.members).mapIndexedNotNull { index, (copyId, member) ->
            val pokemon = member.pokemon
            val from = evolved[index]?.from ?: pokemon.pokemonId
            val (level, experience) = member.progress
            val ability = pokemon.ability.takeIf { index in evolved }
            val kept = saveBattleProgress(userId, copyId, from, pokemon.pokemonId, level, experience, ability)
            evolved[index].takeIf { kept }
        }
    }

    /**
     * Takes from the user the berries [state] tells are eaten, and gives back those that were and no
     * longer are. Only what was really taken comes back, so [state] is returned with it noted down
     */
    private fun settleBerries(userId: Long, copyIds: List<Long>, state: BattleState): BattleState {
        // Those of the Pokémon lent are not of the user
        if (copyIds.isEmpty()) return state
        val eaten = state.berriesEaten()
        val back = state.paidBerries - eaten.keys
        for (index in back) {
            state.player.members[index].pokemon.heldItem?.let { restoreBerry(userId, copyIds[index], it) }
        }
        val paid = eaten.filter { (index, berry) ->
            index !in state.paidBerries && spendBerry(userId, copyIds[index], berry)
        }
        return state.copy(paidBerries = state.paidBerries - back + paid.keys)
    }

    /**
     * Gives another one to those of a battle that has just ended that ate theirs, and tells how each was left. With
     * Eternal Berries what was taken from the user comes back, so none of theirs is spent.
     */
    private fun replaceBerries(userId: Long, copyIds: List<Long>, last: BattleState): List<EatenBerry> {
        if (copyIds.isEmpty()) return emptyList()
        val eternal = hasShinyUpgrade(userId, ETERNAL_BERRIES)
        return last.berriesEaten().map { (index, berry) ->
            val returned = eternal && index in last.paidBerries
            val holds = if (returned) {
                restoreBerry(userId, copyIds[index], berry)
            } else {
                holdAnother(userId, copyIds[index], berry)
            }
            EatenBerry(index, berry, itemsOf(userId)[berry] ?: 0, holds, returned)
        }
    }

    private fun ResultRow.copyIds(): List<Long> = this[Battles.copyIds].split(',').filter { it.isNotEmpty() }.map(String::toLong)

    private fun streakOf(userId: Long, mode: BattleMode) =
        if (mode == BattleMode.STORY) battleStreakOf(userId) else 0

    private fun ResultRow.state(): BattleState =
        Json.decodeFromString<BattleState>(this[Battles.state]).withBerries().withGlobalItems()

    /** One battle change at a time for each user */
    private fun lock(userId: Long) {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
