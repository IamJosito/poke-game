package dev.pokegame.battle

import dev.pokegame.arcade.saveBattleRun
import dev.pokegame.captures.KeptCatch
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.giveShed
import dev.pokegame.captures.holdAnother
import dev.pokegame.captures.keepCatch
import dev.pokegame.captures.meetWild
import dev.pokegame.captures.restoreBerry
import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.captures.spendBerry
import dev.pokegame.captures.teamCopies
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeader
import dev.pokegame.gyms.GymWin
import dev.pokegame.gyms.Gyms
import dev.pokegame.gyms.beatenLeaders
import dev.pokegame.gyms.winGym
import dev.pokegame.items.ItemGain
import dev.pokegame.items.gainItem
import dev.pokegame.prices.PriceList
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.battleStreakOf
import dev.pokegame.reputation.raiseBattleStreak
import dev.pokegame.reputation.reputationOf
import dev.pokegame.reputation.resetBattleStreak
import dev.pokegame.shop.Shop
import dev.pokegame.shop.itemsOf
import dev.pokegame.shop.setItem
import dev.pokegame.users.Users
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.addToWallet
import dev.pokegame.wallet.lockWallet
import java.time.Clock
import kotlin.random.Random
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object Battles : Table("battles") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")
    val mode = varchar("mode", 8)
    val version = integer("version").default(1)
    val copyIds = varchar("copy_ids", 160)
    val state = text("state")
    val runWins = integer("run_wins").default(0)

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
    /** The percentage of extra money that [streak] gives in a zone: once it is won, the one of the next battle */
    val streakBonus: Int = 0,
    /** Only of the one that has just started */
    val events: List<BattleEvent> = emptyList(),
)

/** What came of asking for a battle; unless it [Started] nothing has changed */
sealed interface StartResult {
    data class Started(val battle: Battle) : StartResult

    data object NoTeam : StartResult

    /** The user has not reached the reputation the zone asks for */
    data object ZoneClosed : StartResult

    /** No Pokémon was chosen for the leader, or too many, or one twice, or one that is not of the user */
    data object BadTeam : StartResult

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
}

/** The member of the team at [index] ate a [berry]: [left] in the bag, and whether it now [holds] another one */
data class EatenBerry(val index: Int, val berry: String, val left: Int, val holds: Boolean)

/** What the member of the team at [index] took from a wild Pokémon: [money] is what it paid, if it was a repeated one */
data class WonItem(val index: Int, val itemId: String, val money: Long?)

/** What beating a gym leader gave: the [money] and the item paid, which are not those of the table if something changed them */
data class LeaderWin(val win: GymWin, val money: Int, val item: ItemGain?)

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

/** Keeps the battle of each user and saves what it gave once it is over */
class BattleRepository(
    private val database: Database,
    private val zones: BattleZones,
    private val gyms: Gyms,
    private val random: Random = Random.Default,
    private val clock: Clock = Clock.systemUTC(),
) {
    /**
     * Starts a battle with the team of the user, in the place of the one they had; leaving a story
     * one halfway loses the streak, and the berries eaten in either are replaced first. In a [zone],
     * which the arcade has none of, the rival is one of those there. The one against a gym leader is
     * started by [startGym], and stays as it was.
     */
    suspend fun start(userId: Long, mode: BattleMode, zone: BattleZone? = null): StartResult = query {
        lock(userId)
        // Both are known before touching anything of the battle there was
        if (teamCopies(userId).isEmpty()) {
            return@query StartResult.NoTeam
        }
        if (zone != null && !zone.isOpenFor(userId)) {
            return@query StartResult.ZoneClosed
        }
        val before = battleOf(userId, gym = false)
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        val copies = teamCopies(userId)
        if (before != null && before[Battles.mode] == BattleMode.STORY.id && before.state().phase != Phase.ENDED) {
            resetBattleStreak(userId)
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
        val rival = when {
            zone != null && mode == BattleMode.WILD ->
                zoneWild(zone, zones.hasLegendaries(zone), random) { level, place ->
                    meetWild(userId, now, random, level, place)
                }
            zone != null -> zoneTrainer(zone, team, zones.streak.of(streak), random)
            mode == BattleMode.WILD -> wildRival(team, random) { level -> meetWild(userId, now, random, level) }
            else -> rivalFor(mode, team, reputationOf(userId).level, streak, random)
        }
        val (state, events) = BattleEngine.start(team, rival.team, rival.rules, random)
        val id = replace(before, userId, mode, copies, state, runWins)
        StartResult.Started(battle(id, mode, 1, state, streak, runWins).copy(events = events))
    }

    /**
     * Starts a battle against [leader] with those copies, of the team or of the Boxes and in that order, in
     * the place of the one there was against a leader. The team, the battles of the other modes and
     * their streaks stay as they were.
     */
    suspend fun startGym(userId: Long, leader: GymLeader, copyIds: List<Long>): StartResult = query {
        lock(userId)
        if (copyIds.size !in 1..BattleConfig.TEAM_SIZE || copyIds.toSet().size != copyIds.size) {
            return@query StartResult.BadTeam
        }
        val owned = copiesWithIds(userId, copyIds)
        if (owned.size != copyIds.size) {
            return@query StartResult.BadTeam
        }
        if (!Gyms.isOpen(leader.medal, gyms.medals(beatenLeaders(userId, GymDifficulty.NORMAL)))) {
            return@query StartResult.MedalClosed
        }
        if (owned.any { it.level < leader.requiredLevel }) {
            return@query StartResult.LevelTooLow
        }
        // As when joining the team; those that are already in it fight as they do in the other modes
        val joining = owned.filter { it.teamSlot == null }
        if (joining.any { it.working }) {
            return@query StartResult.CopyWorking
        }
        if (joining.any { it.reserved }) {
            return@query StartResult.CopyReserved
        }
        val held = owned.mapNotNull { it.heldItem }
        if (held.toSet().size != held.size) {
            return@query StartResult.ItemRepeated
        }
        val before = battleOf(userId, gym = true)
        if (before != null && before.state().phase != Phase.ENDED) {
            replaceBerries(userId, before.copyIds(), before.state())
        }
        // Read again, as it may have just had a berry back
        val byId = copiesWithIds(userId, copyIds).associateBy { it.id }
        val copies = copyIds.map(byId::getValue)
        val rival = leaderRival(leader, random)
        val (state, events) = BattleEngine.start(copies.map { it.toBattle() }, rival.team, rival.rules, random)
        val id = replace(before, userId, BattleMode.GYM, copies, state)
        StartResult.Started(battle(id, BattleMode.GYM, 1, state, 0, 0).copy(events = events))
    }

    /** The battle the user has, over or not: that of a gym waits apart from the one of all the other modes */
    private fun battleOf(userId: Long, gym: Boolean): ResultRow? = Battles.selectAll()
        .where {
            val mode = BattleMode.GYM.id
            (Battles.userId eq userId) and (if (gym) Battles.mode eq mode else Battles.mode neq mode)
        }
        .singleOrNull()

    /** Saves a battle that starts in the place of the one there was [before], and answers its id */
    private fun replace(
        before: ResultRow?,
        userId: Long,
        mode: BattleMode,
        copies: List<PokemonCopy>,
        state: BattleState,
        runWins: Int = 0,
    ): Long {
        if (before != null) Battles.deleteWhere { Battles.id eq before[Battles.id] }
        return Battles.insert {
            it[Battles.userId] = userId
            it[Battles.mode] = mode.id
            it[copyIds] = copies.joinToString(",") { copy -> copy.id.toString() }
            it[Battles.state] = Json.encodeToString(state)
            it[Battles.runWins] = runWins
        }[Battles.id]
    }

    /** The battle of that mode the user has not finished, to go on with it; null when there is none */
    suspend fun current(userId: Long, mode: BattleMode): Battle? = query {
        val row = Battles.selectAll()
            .where { (Battles.userId eq userId) and (Battles.mode eq mode.id) }
            .singleOrNull() ?: return@query null
        val state = row.state().takeIf { it.phase != Phase.ENDED } ?: return@query null
        battle(row[Battles.id], mode, row[Battles.version], state, streakOf(userId, mode), row[Battles.runWins])
    }

    /**
     * Gives up that battle, which saves nothing of it: a story one ends the streak and an arcade
     * one the series, which is then ranked. The berries eaten in it are gone, and replaced as in any
     * other ending. One that is over is left as it is. Null when the user has no such battle.
     */
    suspend fun abandon(userId: Long, battleId: Long): List<EatenBerry>? = query {
        lock(userId)
        val row = Battles.selectAll()
            .where { (Battles.id eq battleId) and (Battles.userId eq userId) }
            .forUpdate()
            .singleOrNull() ?: return@query null
        if (row.state().phase == Phase.ENDED) {
            emptyList()
        } else {
            when (row[Battles.mode]) {
                BattleMode.STORY.id -> resetBattleStreak(userId)
                BattleMode.ARCADE.id -> saveBattleRun(userId, row[Battles.runWins])
            }
            Battles.deleteWhere { Battles.id eq battleId }
            replaceBerries(userId, row.copyIds(), row.state())
        }
    }

    /**
     * Plays [action] on that battle, which must be at [version]. A ball thrown is spent, whatever comes of
     * it, and with a catch the copy is kept and paid as any other capture. The berries eaten in it are gone
     * at once, and back as soon as they are had back. When it ends, the experience, levels and
     * evolutions of the team, the money, the reputation, the rare items and the streak are saved in the same
     * transaction, with what was taken from a wild Pokémon, paid at the [prices] of now when the
     * user already has it. Beating a gym leader pays by its own table, and is noted down there too, so the
     * first win is only paid once.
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
        val played = turn(state, action) ?: return@query PlayResult.Invalid
        if (action is Action.ThrowBall) {
            val left = Shop.throwBall(itemsOf(userId), action.ball) ?: return@query PlayResult.NoBall
            setItem(userId, action.ball, left.getValue(action.ball))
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
        var events = result.events
        if (result.state.phase == Phase.ENDED) {
            val evolved = saveTeam(userId, row.copyIds(), result)
            berries = replaceBerries(userId, row.copyIds(), result.state)
            items = result.state.spoils().map { (index, item) ->
                WonItem(index, item, gainItem(userId, item, prices).money)
            }
            if (result.state.outcome == Outcome.WON && result.state.rules.givesRares) {
                rare = winRare(userId, prices, random)
            }
            val leader = result.state.rules.leader?.let(gyms::leader)
            if (leader != null && result.state.outcome == Outcome.WON) {
                val win = winGym(userId, GymDifficulty.NORMAL, gyms, leader, clock.instant())
                val paid = leaderRewards(result.state, win.reward)
                events = events.map { if (it is BattleEvent.Rewards) paid else it }
                gym = LeaderWin(win, paid.money, win.reward.itemId?.let { gainItem(userId, it, prices) })
            }
            val rewards = events.filterIsInstance<BattleEvent.Rewards>().singleOrNull()
            if (result.state.outcome == Outcome.CAUGHT) {
                val ranked = checkNotNull(result.state.rules.catching).ranked
                val wild = result.state.rival.current.pokemon
                val ball = (action as? Action.ThrowBall)?.ball
                caught = keepCatch(userId, wild, ranked, result.state.itemOfCaught(), prices, clock.instant(), ball)
            }
            // After the one that was caught, which goes first if there is room for one only
            events = events.map {
                if (it is BattleEvent.Evolved && it in evolved) it.copy(shed = giveShed(userId, row.copyIds()[it.index], it.from)) else it
            }
            balance = addToWallet(userId, Money(rewards?.money?.toLong() ?: 0))
            reputation = rewards?.let { awardReputation(userId, it.reputation) } ?: reputationOf(userId)
            if (mode == BattleMode.STORY) {
                if (result.state.outcome == Outcome.WON) raiseBattleStreak(userId) else resetBattleStreak(userId)
            }
            // Losing or fleeing ends the series, which is then ranked
            if (mode == BattleMode.ARCADE && result.state.outcome != Outcome.WON) {
                saveBattleRun(userId, runWins)
            }
        }
        val battle = battle(battleId, mode, version + 1, result.state, streakOf(userId, mode), runWins)
        PlayResult.Played(battle, events, balance, reputation, berries, items, rare, caught, gym)
    }

    /** With what its zone adds, which is kept in its rules */
    private fun battle(id: Long, mode: BattleMode, version: Int, state: BattleState, streak: Int, runWins: Int): Battle {
        val zone = state.rules.zone?.let(zones::zone)
        val streakBonus = if (zone == null) 0 else zones.streak.of(streak)
        return Battle(id, mode, version, state, streak, runWins, zone, state.rules.leader?.let(gyms::leader), streakBonus)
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
            val ability = pokemon.ability.takeIf { index in evolved }
            val kept = saveBattleProgress(userId, copyId, from, pokemon.pokemonId, pokemon.level, pokemon.experience, ability)
            evolved[index].takeIf { kept }
        }
    }

    /**
     * Takes from the user the berries [state] tells are eaten, and gives back those that were and no
     * longer are. Only what was really taken comes back, so [state] is returned with it noted down
     */
    private fun settleBerries(userId: Long, copyIds: List<Long>, state: BattleState): BattleState {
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

    /** Gives another one to those of a battle that has just ended that ate theirs, and tells how each was left */
    private fun replaceBerries(userId: Long, copyIds: List<Long>, last: BattleState): List<EatenBerry> =
        last.berriesEaten().map { (index, berry) ->
            val holds = holdAnother(userId, copyIds[index], berry)
            EatenBerry(index, berry, itemsOf(userId)[berry] ?: 0, holds)
        }

    private fun ResultRow.copyIds(): List<Long> = this[Battles.copyIds].split(',').map(String::toLong)

    private fun streakOf(userId: Long, mode: BattleMode) =
        if (mode == BattleMode.STORY) battleStreakOf(userId) else 0

    private fun ResultRow.state(): BattleState =
        Json.decodeFromString<BattleState>(this[Battles.state]).withBerries()

    /** One battle change at a time for each user */
    private fun lock(userId: Long) {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
