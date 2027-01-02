package dev.pokegame.battle

import dev.pokegame.CodedErrorResponse
import dev.pokegame.ErrorResponse
import dev.pokegame.camp.CampGrowth
import dev.pokegame.captures.CaughtItemResponse
import dev.pokegame.captures.CopyResponse
import dev.pokegame.captures.KeptCatch
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.toResponse
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeagues
import dev.pokegame.gyms.GymRewardResponse
import dev.pokegame.gyms.HallEntryResponse
import dev.pokegame.gyms.LEAGUE_BATTLES
import dev.pokegame.gyms.LeagueRivalResponse
import dev.pokegame.gyms.gymDifficulty
import dev.pokegame.gyms.toResponse
import dev.pokegame.items.GlobalItem
import dev.pokegame.items.ItemGain
import dev.pokegame.items.REPEATED_RARE_PAY
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.prices.PriceRepository
import dev.pokegame.reputation.ChooseRareRequest
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationResponse
import dev.pokegame.reputation.toResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.tournament.TournamentEndResponse
import dev.pokegame.tournament.toResponse
import dev.pokegame.wallet.EarningsResponse
import dev.pokegame.wallet.WalletResponse
import dev.pokegame.wallet.toResponse
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.delete
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.put
import io.ktor.server.routing.route
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

/**
 * [zone] is where to fight; only the modes with zones have any. Against a gym, who the [leader] is and the
 * [team], the ids of the copies that fight, in their order. The [difficulty] is that of the gym or of the league,
 * normal without it.
 */
@Serializable
data class StartBattleRequest(
    val mode: String,
    val zone: String? = null,
    val leader: String? = null,
    val team: List<Long> = emptyList(),
    val difficulty: String? = null,
    /** The species the whistle calls, only against the wild ones of a zone */
    val species: Int? = null,
)

/** The levels of the Pokémon of a zone */
@Serializable
data class LevelRangeResponse(val min: Int, val max: Int)

/** [version] is the one of the battle the action was chosen in */
@Serializable
data class GentleHitRequest(val enabled: Boolean)

@Serializable
data class TurnRequest(val version: Int, val action: Action)

/** Why a move is blocked, the turns it will last and, under Encore, the only one that can be used */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class BlockResponse(
    val reason: BlockReason,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val turns: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val move: String? = null,
)

/** A move of a member of the player; [disabled] when it cannot be chosen */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class MoveResponse(
    val id: String,
    val pp: Int,
    val maxPp: Int,
    val disabled: Boolean,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val block: BlockResponse? = null,
)

/** What a transformed Pokémon looks like; [sprite] is that of the form the other one was in, if it was in any */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class TransformedResponse(
    val pokemonId: Int,
    val shiny: Boolean,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
)

/** One member of a side; the moves of the rival are not told */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CombatantResponse(
    val pokemonId: Int,
    val shiny: Boolean,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val nickname: String? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val gender: String? = null,
    val level: Int,
    val experience: Int,
    val experienceToNext: Int,
    val hp: Int,
    val maxHp: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val status: Status? = null,
    val confused: Boolean,
    val moves: List<MoveResponse>,
    /** Held by a move, so it cannot be switched */
    val trapped: Boolean,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val transformedInto: TransformedResponse? = null,
    /** Only those that are not 0 */
    val stages: Map<Stat, Int>,
    /** The item it holds; that of the rival is only told once it has been seen */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val heldItem: String? = null,
    /** The last one it has spent in this battle, which is always seen */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val spentItem: String? = null,
    /** Those it has now, which a move may have changed */
    val types: List<String>,
    /** What the moves have left on it, if anything */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val lasting: List<LastingResponse> = emptyList(),
    /** Behind a Substitute */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val substitute: Boolean = false,
    /** Out of sight with this move, until it strikes */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hiding: String? = null,
    /** Taken up in the air by the Sky Drop of the other one */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val aloft: Boolean = false,
    /** The ability it has now, when it is not its own */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val ability: String? = null,
    /** The stats a move has swapped or shared */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val altered: List<AlteredResponse> = emptyList(),
    /** The sprite of the form it is in, when it is not its own */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
    /** Only of the player: a disguised rival is told as who it looks like */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val disguise: Disguise? = null,
    /** Only when it fights at a lower [level]: the one it has out of here, which the experience is of */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val realLevel: Int? = null,
)

/** What a stat was and is now, apart from its stages; of the rival only which one it is */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AlteredResponse(
    val stat: Stat,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val from: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val to: Int? = null,
)

/** The stats a move has altered, without the numbers unless they are its [own] */
private fun Combatant.alteredStats(own: Boolean): List<AlteredResponse> {
    val before = naturalStats ?: return emptyList()
    return listOf(
        Triple(Stat.ATTACK, before.attack, stats.attack),
        Triple(Stat.DEFENSE, before.defense, stats.defense),
        Triple(Stat.SPECIAL_ATTACK, before.specialAttack, stats.specialAttack),
        Triple(Stat.SPECIAL_DEFENSE, before.specialDefense, stats.specialDefense),
        Triple(Stat.SPEED, before.speed, stats.speed),
    ).filter { (_, from, to) -> from != to }
        .map { (stat, from, to) -> if (own) AlteredResponse(stat, from, to) else AlteredResponse(stat) }
}

/** [turns] are the ends of turn it will still last, when they are known */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class LastingResponse(val id: Lasting, @EncodeDefault(EncodeDefault.Mode.NEVER) val turns: Int? = null)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class SideResponse(
    val active: Int,
    val members: List<CombatantResponse>,
    /** What waits on this side for those that come out, with its layers */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val hazards: Map<Hazard, Int> = emptyMap(),
    /** What guards this side, with the turns left */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val barriers: Map<Barrier, Int> = emptyMap(),
    /** Whoever comes out next gets what Baton Pass leaves */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val passing: Boolean = false,
    /** What it is choosing is which of the fainted ones a Revival Blessing is for */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reviving: Boolean = false,
    /** The move that makes the one that is out leave, while who takes its place is chosen */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val leavingWith: String? = null,
)

@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class BattleResponse(
    val id: Long,
    val mode: String,
    val version: Int,
    val turn: Int,
    val phase: Phase,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val outcome: Outcome? = null,
    val canFlee: Boolean,
    val difficulty: Difficulty,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val trainer: TrainerCategory? = null,
    val streak: Int,
    val runWins: Int,
    /** The id of the zone it is fought in, or null out of them */
    val zone: String?,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val zoneLevels: LevelRangeResponse? = null,
    /** The percentage of extra money that [streak] gives against the trainers of the zones */
    val streakBonus: Int,
    val player: SideResponse,
    val rival: SideResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val weather: WeatherState? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val terrain: TerrainState? = null,
    /** What is over the whole field, with the turns left */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val rooms: Map<Room, Int> = emptyMap(),
    /** What the entry abilities did, only when the battle has just started */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val events: List<BattleEvent>? = null,
    /** The id of the gym leader it is fought against and the medal they give, only in that mode */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val leader: String? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val medal: Int? = null,
    /** Only in the league */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val league: LeagueBattleResponse? = null,
    /** Only in the tournament */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val tournament: TournamentBattleResponse? = null,
    /** Normal or hard, only of a gym or of the league */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val gymDifficulty: String? = null,
    /** The shiny chain, only against a wild one with the upgrade that keeps it */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val chain: ChainResponse? = null,
    /** Whether Gentle Hit is on, only against a wild one and with the upgrade */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val gentleHit: Boolean? = null,
    /** The global items of the player, as they were when it started */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val globalItems: List<GlobalItem> = emptyList(),
)

/** The [length] captures in a row of one species, and the [percent] they add to the chance of a shiny one */
@Serializable
data class ChainResponse(val pokemonId: Int, val length: Int, val percent: Double, val full: Boolean)

/** Who a battle of the tournament is against, by their [index] in it; [woman] as in `/api/tournament` */
@Serializable
data class TournamentRivalResponse(val index: Int, val name: String, val category: TrainerCategory, val woman: Boolean)

/** Which [round] of the tournament a battle is, from 1 to 4 */
@Serializable
data class TournamentBattleResponse(val round: Int, val rival: TournamentRivalResponse)

/** Who a battle of the league is against, as `rival` is already their team, and which of the five it is */
@Serializable
data class LeagueBattleResponse(
    val rival: String,
    val region: String,
    val type: String?,
    val number: Int,
    val champion: Boolean,
)

/**
 * A berry the member of the team at [index] has eaten in a battle that is over: how many are [left]
 * in the bag, and whether it [holds] another one
 */
@Serializable
data class EatenBerryResponse(
    val index: Int,
    val berry: String,
    val left: Int,
    val holds: Boolean,
    /** The same one is back, with Eternal Berries */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val returned: Boolean = false,
)

/**
 * An item the member of the team at [index] took from a wild Pokémon in a battle that is over; [money]
 * is what was paid for it as the user already had one
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class WonItemResponse(
    val index: Int,
    val itemId: String,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val money: Long? = null,
)

/** How many wins of those needed for the next rare item to choose there are */
@Serializable
data class RareProgressResponse(val wins: Int, val of: Int)

/** The rare item a win gave at random; [money] is what was paid for it as the user already had it */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class WonRareResponse(val itemId: String, @EncodeDefault(EncodeDefault.Mode.NEVER) val money: Long? = null)

/** The rare item to choose; with no [options] left it has the [money] it pays instead */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class PendingRareResponse(
    val options: List<String>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val money: Long? = null,
)

/** The rare items of the story battles at very hard: [won] only comes with the turn that wins one */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class RareResponse(
    val progress: RareProgressResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val won: WonRareResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val choice: PendingRareResponse? = null,
)

/** The item given, or null when there was none to give, the [money] paid instead and what is left */
@Serializable
data class ChosenBattleRareResponse(
    val itemId: String?,
    val money: Long?,
    val rare: RareResponse,
    val wallet: WalletResponse,
)

/** What giving up a battle leaves; [league] and [tournament], only if it was one of theirs, are as when losing it */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class AbandonResponse(
    val berries: List<EatenBerryResponse>,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val league: LeagueEndResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val tournament: TournamentEndResponse? = null,
    /** It was against a trainer, and the Protected streak has kept the streak */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val streakProtected: Boolean = false,
)

/**
 * The wild Pokémon caught: its [copy], null when it was not kept, how many of its species there are, the
 * reputation it gave, the item it held and what the capture [earned], which leaves out what was paid for that
 * item
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CaughtResponse(
    val copy: CopyResponse?,
    val quantity: Int,
    val reputationGained: Int,
    val heldItem: CaughtItemResponse?,
    val earned: EarningsResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationBoost: ReputationBoost? = null,
)

/**
 * What beating a gym leader gave. [medal] is the one just won, null when the user had it already; [opened],
 * the next one, whose leaders can be fought from now on; [reward], what was paid, and [allMedals], whether
 * this win is the one that completes them
 */
@Serializable
data class GymWinResponse(
    val firstWin: Boolean,
    val medal: Int?,
    val opened: Int?,
    val reward: GymRewardResponse,
    val allMedals: Boolean,
    /** Whose medals they are: normal or hard */
    val difficulty: String,
)

/**
 * How a battle of the league ended. [reward], what was paid, and [firstWin], whether it is the first time that
 * [number] is ever won, are of a win; [champion] tells that it was the last one, with the [hallOfFame] entry it
 * left. After losing, [nextRivals] are those of the new draw.
 */
@Serializable
data class LeagueEndResponse(
    val won: Boolean,
    val number: Int,
    val firstWin: Boolean,
    val reward: GymRewardResponse?,
    val champion: Boolean,
    val hallOfFame: HallEntryResponse?,
    val nextRivals: List<LeagueRivalResponse>?,
    val difficulty: String,
)

/** What a turn did; [wallet], [reputation], [berries] and, if there is any, [items], [rare], [caught], [gym], [league] and [tournament] only come with the one that ends the battle */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class TurnResponse(
    val events: List<BattleEvent>,
    val battle: BattleResponse,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val wallet: WalletResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputation: ReputationResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val berries: List<EatenBerryResponse>? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val items: List<WonItemResponse>? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val rare: RareResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val caught: CaughtResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val gym: GymWinResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val league: LeagueEndResponse? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val tournament: TournamentEndResponse? = null,
    /** Only when the battle gave reputation, but for that of a capture, which is in [caught] */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val reputationBoost: ReputationBoost? = null,
    /** What those of the Camp got, once the battle is over */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val camp: List<CampGrowth> = emptyList(),
    /** Lost against a trainer, but the Protected streak has kept the streak */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val streakProtected: Boolean = false,
)

private const val NO_MODE = "mode must be story, arcade, wild, gym, league, tournament or weekly"

/** The modes that can be played in a zone */
private val ZONE_MODES = setOf(BattleMode.STORY, BattleMode.WILD)

/** The battles of an account, played on the server: the browser only says what the player does. */
fun Route.battleRoutes(
    battles: BattleRepository,
    zones: BattleZones,
    gyms: GymLeagues,
    sessions: SessionRepository,
    prices: PriceRepository,
) {
    route("/api/battles") {
        post {
            val userId = call.requireUserId(sessions) ?: return@post
            val request = runCatching { call.receive<StartBattleRequest>() }.getOrNull()
            val mode = request?.mode?.let(BattleMode::of)
                ?: return@post call.respond(HttpStatusCode.BadRequest, ErrorResponse(NO_MODE))
            val zone = request.zone?.let(zones::zone)
            if (request.zone != null && (zone == null || mode !in ZONE_MODES)) {
                return@post call.respondCoded(HttpStatusCode.BadRequest, "There is no such zone in that mode", "NO_ZONE")
            }
            val difficulty = call.gymDifficulty(request.difficulty) ?: return@post
            val result = when (mode) {
                BattleMode.GYM -> {
                    val leader = request.leader?.let(gyms[difficulty]::leader)
                        ?: return@post call.respondCoded(HttpStatusCode.BadRequest, "There is no such leader", "NO_LEADER")
                    battles.startGym(userId, leader, request.team, difficulty)
                }
                BattleMode.LEAGUE -> battles.startLeague(userId, difficulty)
                BattleMode.TOURNAMENT -> battles.startTournament(userId)
                BattleMode.WEEKLY -> battles.startWeekly(userId, request.team)
                else -> battles.start(userId, mode, zone, request.species)
            }
            call.respondStart(result)
        }

        get("/current") {
            val userId = call.requireUserId(sessions) ?: return@get
            val mode = call.request.queryParameters["mode"]?.let(BattleMode::of)
                ?: return@get call.respond(HttpStatusCode.BadRequest, ErrorResponse(NO_MODE))
            val difficulty = call.gymDifficulty(call.request.queryParameters["difficulty"]) ?: return@get
            val battle = battles.current(userId, mode, difficulty) ?: return@get call.respondNotFound()
            call.respond(battle.toResponse())
        }

        // The switch of Gentle Hit, which is kept between battles; 409 without the upgrade
        put("/gentle-hit") {
            val userId = call.requireUserId(sessions) ?: return@put
            val request = runCatching { call.receive<GentleHitRequest>() }.getOrNull()
                ?: return@put call.respond(HttpStatusCode.BadRequest, ErrorResponse("enabled must be true or false"))
            if (!battles.setGentleHit(userId, request.enabled)) {
                return@put call.respondCoded(HttpStatusCode.Conflict, "That upgrade is not yours", "NOT_OWNED")
            }
            call.respond(request)
        }
        get("/rare") {
            val userId = call.requireUserId(sessions) ?: return@get
            call.respond(battles.rare(userId).toResponse())
        }

        // 400 for an item that is not one of the options, which may have changed since they were asked for
        post("/rare/choice") {
            val userId = call.requireUserId(sessions) ?: return@post
            val itemId = call.receive<ChooseRareRequest>().itemId
            val (result, balance) = battles.chooseRare(userId, itemId, prices.current())
            when (result) {
                is ChooseBattleRareResult.Chosen -> call.respond(
                    ChosenBattleRareResponse(
                        result.rare.itemId,
                        result.rare.money,
                        result.standing.toResponse(),
                        balance.toResponse(),
                    ),
                )
                ChooseBattleRareResult.NotAnOption ->
                    call.respond(HttpStatusCode.BadRequest, ErrorResponse("not one of the options"))
                ChooseBattleRareResult.NonePending ->
                    call.respond(HttpStatusCode.Conflict, ErrorResponse("no rare item to choose"))
            }
        }

        delete("/{id}") {
            val userId = call.requireUserId(sessions) ?: return@delete
            val id = call.parameters["id"]?.toLongOrNull() ?: return@delete call.respondNotFound()
            val left = battles.abandon(userId, id) ?: return@delete call.respondNotFound()
            call.respond(
                AbandonResponse(
                    left.berries.map { it.toResponse() },
                    left.league?.toResponse(gyms, left.difficulty),
                    left.tournament?.toResponse(),
                    left.streakProtected,
                ),
            )
        }

        post("/{id}/turn") {
            val userId = call.requireUserId(sessions) ?: return@post
            val id = call.parameters["id"]?.toLongOrNull() ?: return@post call.respondNotFound()
            val request = runCatching { call.receive<TurnRequest>() }.getOrNull()
                ?: return@post call.respondInvalidAction()
            when (val result = battles.play(userId, id, request.version, request.action, prices.current())) {
                is PlayResult.Played -> call.respond(result.toResponse(gyms))
                PlayResult.NotFound -> call.respondNotFound()
                PlayResult.Ended ->
                    call.respondCoded(HttpStatusCode.Conflict, "That battle is over", "BATTLE_ENDED")
                PlayResult.Stale ->
                    call.respondCoded(HttpStatusCode.Conflict, "That battle has moved on", "STALE_VERSION")
                PlayResult.Invalid -> call.respondInvalidAction()
                PlayResult.NoBall ->
                    call.respondCoded(HttpStatusCode.Conflict, "There is none of that ball left", "NO_BALL")
            }
        }
    }
}

/** The battle that has just started, or why there is none */
private suspend fun ApplicationCall.respondStart(result: StartResult) = when (result) {
    is StartResult.Started ->
        respond(HttpStatusCode.Created, result.battle.toResponse().copy(events = result.battle.events.asSeen()))
    else -> respondRefused(result)
}

/** Why a battle, or a league, was not started */
internal suspend fun ApplicationCall.respondRefused(result: StartResult) {
    when (result) {
        is StartResult.Started -> error("Nothing was refused")
        StartResult.NoTeam ->
            respondCoded(HttpStatusCode.Conflict, "You need a team to battle", "NO_TEAM")
        StartResult.ZoneClosed ->
            respondCoded(HttpStatusCode.Conflict, "That zone is not open yet", "ZONE_CLOSED")
        StartResult.NoWhistle -> respondCoded(HttpStatusCode.Conflict, "That upgrade is not yours", "NOT_OWNED")
        StartResult.WhistleUsed ->
            respondCoded(HttpStatusCode.Conflict, "The whistle is already used today", "WHISTLE_USED")
        StartResult.BadSpecies ->
            respondCoded(HttpStatusCode.BadRequest, "The whistle cannot call that species there", "BAD_SPECIES")
        StartResult.BadTeam -> respondCoded(
            HttpStatusCode.BadRequest,
            "Choose from 1 to ${BattleConfig.TEAM_SIZE} different Pokémon of yours",
            "BAD_TEAM",
        )
        StartResult.HardClosed ->
            respondCoded(HttpStatusCode.Conflict, "Win the 8 medals in normal first", "HARD_CLOSED")
        StartResult.MedalClosed ->
            respondCoded(HttpStatusCode.Conflict, "Beat a leader of the medal before first", "MEDAL_CLOSED")
        StartResult.LevelTooLow ->
            respondCoded(HttpStatusCode.Conflict, "A Pokémon does not reach the level needed", "LEVEL_TOO_LOW")
        StartResult.CopyWorking ->
            respondCoded(HttpStatusCode.Conflict, "A Pokémon is on the farm or at the daycare", "COPY_WORKING")
        StartResult.CopyReserved -> respondCoded(
            HttpStatusCode.Conflict,
            "That Pokémon waits for the answer of a friend or fights one",
            "COPY_RESERVED",
        )
        StartResult.ItemRepeated -> respondCoded(
            HttpStatusCode.Conflict,
            "Two Pokémon of the team cannot hold the same item",
            "ITEM_REPEATED",
        )
        StartResult.CopyGone ->
            respondCoded(HttpStatusCode.Conflict, "A Pokémon of the team is no longer yours", "COPY_GONE")
        StartResult.LeagueClosed ->
            respondCoded(HttpStatusCode.Conflict, "Win the 8 medals first", "LEAGUE_CLOSED")
        StartResult.LeagueRunning ->
            respondCoded(HttpStatusCode.Conflict, "You are already in the league", "LEAGUE_RUNNING")
        StartResult.NoRun -> respondNoRun()
        StartResult.TournamentClosed ->
            respondCoded(HttpStatusCode.Conflict, "Win the 8 medals first", "TOURNAMENT_CLOSED")
        StartResult.TournamentRunning ->
            respondCoded(HttpStatusCode.Conflict, "You are already in a tournament", "TOURNAMENT_RUNNING")
        StartResult.NoTournament -> respondNoTournament()
        StartResult.ChallengeLocked ->
            respondCoded(HttpStatusCode.Conflict, "Buy the weekly challenge first", "CHALLENGE_LOCKED")
        StartResult.ChallengeWon ->
            respondCoded(HttpStatusCode.Conflict, "This week's challenge is already won", "CHALLENGE_WON")
    }
}

internal suspend fun ApplicationCall.respondNoTournament() =
    respondCoded(HttpStatusCode.Conflict, "You are not in a tournament", "NO_TOURNAMENT")

internal suspend fun ApplicationCall.respondNoRun() =
    respondCoded(HttpStatusCode.Conflict, "You are not in the league", "NO_RUN")

internal suspend fun ApplicationCall.respondCoded(status: HttpStatusCode, error: String, code: String) =
    respond(status, CodedErrorResponse(error, code))

private suspend fun ApplicationCall.respondNotFound() =
    respond(HttpStatusCode.NotFound, ErrorResponse("That battle does not exist"))

private suspend fun ApplicationCall.respondInvalidAction() =
    respondCoded(HttpStatusCode.BadRequest, "That action is not allowed", "INVALID_ACTION")

private fun PlayResult.Played.toResponse(gyms: GymLeagues) =
    TurnResponse(
        events.asSeen(),
        battle.toResponse(),
        balance?.toResponse(),
        reputation?.toResponse(),
        berries?.map { it.toResponse() },
        items?.ifEmpty { null }?.map { WonItemResponse(it.index, it.itemId, it.money) },
        rare?.let { it.standing.toResponse(it.won) },
        caught?.toResponse(),
        gym?.toResponse(battle.state.rules.gymDifficulty),
        league?.toResponse(gyms, battle.state.rules.gymDifficulty),
        tournament?.toResponse(),
        boost,
        camp,
        streakProtected,
    )

private fun LeagueResult.toResponse(gyms: GymLeagues, difficulty: GymDifficulty) = LeagueEndResponse(
    end.won,
    end.number,
    end.firstWin,
    end.reward?.copy(money = checkNotNull(money))?.toResponse(item?.money),
    champion = end.entry != null,
    end.entry?.toResponse(gyms[difficulty].league),
    end.nextRivals?.map { it.toResponse(gyms[difficulty].league) },
    difficulty.id,
)

private fun LeaderWin.toResponse(difficulty: GymDifficulty) = GymWinResponse(
    win.firstWin,
    win.medal,
    win.opened,
    win.reward.copy(money = money).toResponse(item?.money),
    win.allMedals,
    difficulty.id,
)

private fun KeptCatch.toResponse() =
    CaughtResponse(
        copy?.toResponse(),
        quantity,
        reputationGained,
        heldItem?.let { CaughtItemResponse(it.itemId, it.money) },
        earned.toResponse(),
        boost,
    )

private fun RareStanding.toResponse(won: ItemGain? = null) = RareResponse(
    RareProgressResponse(wins, WINS_PER_RARE),
    won?.let { WonRareResponse(it.itemId, it.money) },
    options?.let { PendingRareResponse(it, REPEATED_RARE_PAY.takeIf { _ -> it.isEmpty() }) },
)

internal fun EatenBerry.toResponse() = EatenBerryResponse(index, berry, left, holds, returned)

private fun Battle.toResponse(): BattleResponse = BattleResponse(
    id,
    mode.id,
    version,
    state.turn,
    state.phase,
    state.outcome,
    state.rules.canFlee && !state.fleeBlocked(),
    state.rules.difficulty,
    state.rules.trainer,
    streak,
    runWins,
    zone?.id,
    zone?.let { LevelRangeResponse(it.minLevel, it.maxLevel) },
    streakBonus,
    state.player.toResponse(state, SideId.PLAYER),
    state.rival.toResponse(state, SideId.RIVAL),
    state.weather?.seen(),
    state.terrain?.seen(),
    state.rooms,
    leader = leader?.id,
    medal = leader?.medal,
    league = leagueRival?.let {
        LeagueBattleResponse(it.id, it.region, it.type, checkNotNull(number), number == LEAGUE_BATTLES)
    },
    tournament = tournament?.let {
        val category = checkNotNull(state.rules.trainer)
        TournamentBattleResponse(it.round, TournamentRivalResponse(it.rival, it.name, category, it.woman))
    },
    gymDifficulty = state.rules.gymDifficulty.id.takeIf { leader != null || leagueRival != null },
    chain = chain?.let { ChainResponse(it.pokemonId, it.length, it.percent, it.full) },
    gentleHit = gentleHit,
    globalItems = state.rules.globalItems?.get(SideId.PLAYER).orEmpty().sorted(),
)

/** The Pokémon lent for the tournament, as they start each battle */
internal fun lentTeamResponse(pokemon: List<NewPokemon>): List<CombatantResponse> {
    val team = Team(pokemon.map(::combatant))
    return team.toResponse(BattleState(team, team, BattleRules(OpponentKind.TRAINER)), SideId.PLAYER).members
}

internal fun Team.toResponse(state: BattleState, side: SideId): SideResponse =
    if (side == SideId.PLAYER) told(state, side) else seen().told(state, side)

private fun Team.told(state: BattleState, side: SideId) = SideResponse(
    active,
    members.mapIndexed { index, it ->
        val showMoves = side == SideId.PLAYER
        val pokemon = it.pokemon
        CombatantResponse(
            pokemon.pokemonId,
            pokemon.shiny,
            pokemon.nickname,
            pokemon.gender,
            pokemon.level,
            it.progress.experience,
            Pokedex.experienceToNext(pokemon.pokemonId, it.progress.level, it.progress.experience),
            it.hp,
            it.stats.hp,
            it.status,
            it.confusion > 0,
            if (showMoves) {
                it.moves.map { move ->
                    val block = if (index == active) state.blockOf(side, move.id) else null
                    MoveResponse(
                        move.id,
                        move.pp,
                        move.maxPp,
                        !state.canUse(side, index, move),
                        block?.let { why -> BlockResponse(why.reason, why.turns, why.move) },
                    )
                }
            } else {
                emptyList()
            },
            if (index == active) state.trapped(side) else it.trapped,
            it.transformed?.let { into -> TransformedResponse(into.pokemonId, into.shiny, into.form?.sprite) },
            it.stages.filterValues { stage -> stage != 0 },
            it.heldItem.takeIf { _ -> side == SideId.PLAYER || it.itemSeen },
            it.spentItem,
            it.types.filter { type -> type != NO_TYPE },
            it.lasting.map { (id, turns) -> LastingResponse(id, turns) },
            it.substitute > 0,
            if (it.aloft) null else hidingMove(it),
            it.aloft,
            it.abilityOverride,
            it.alteredStats(own = side == SideId.PLAYER),
            it.form?.sprite,
            if (index == active) disguiseOf(it) else null,
            it.real?.level,
        )
    },
    state.side(side).hazards,
    state.side(side).barriersSeen(),
    side in state.passing,
    side in state.reviving,
    state.leavingWith(side),
)
