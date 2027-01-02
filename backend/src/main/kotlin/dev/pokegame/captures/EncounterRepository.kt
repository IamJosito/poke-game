package dev.pokegame.captures

import dev.pokegame.database.InstantColumnType
import dev.pokegame.items.ItemGain
import dev.pokegame.items.WildHeldItems
import dev.pokegame.items.gainItem
import dev.pokegame.prices.PriceList
import dev.pokegame.reputation.ReputationBoost
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.captureBoost
import dev.pokegame.reputation.capturePoints
import dev.pokegame.reputation.raiseStoryStreak
import dev.pokegame.reputation.reputationOf
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.fameOf
import dev.pokegame.shinyshop.chainCapture
import dev.pokegame.shinyshop.wildBoostsOf
import dev.pokegame.shop.activeBerriesOf
import dev.pokegame.users.catchesAlwaysShiny
import dev.pokegame.tokens.WeeklyMission
import dev.pokegame.tokens.countMission
import dev.pokegame.tokens.settleSpeciesTokens
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.payCapture
import dev.pokegame.wallet.rarityOf
import dev.pokegame.wallet.walletOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.ResultRow
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.isNull
import org.jetbrains.exposed.v1.core.java.javaUUID
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.TransactionManager
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.util.UUID
import kotlin.random.Random

private object Encounters : Table("encounters") {
    val id = javaUUID("id")
    val userId = long("user_id").nullable()
    val guestId = javaUUID("guest_id").nullable()
    val pokemon = text("pokemon")
    val ranked = bool("ranked")
    val heldItem = varchar("held_item", 32).nullable()
    val createdAt = registerColumn("created_at", InstantColumnType())
    val usedAt = registerColumn("used_at", InstantColumnType()).nullable()

    override val primaryKey = PrimaryKey(id)
}

/** How long a wild Pokémon waits to be caught */
val ENCOUNTER_DURATION: Duration = Duration.ofMinutes(30)

/** Encounters this old are deleted, used or not; until then an expired one is told apart */
private val ENCOUNTER_KEPT: Duration = Duration.ofHours(1)

/** Tells the locks of the encounters apart from any other */
private const val ENCOUNTER_LOCK = 1

/** A wild Pokémon met. */
data class Encounter(val id: UUID, val pokemon: NewPokemon)

/** What happened when an encounter was about to be caught. */
sealed interface CatchResult<out T> {
    data class Caught<T>(val value: T) : CatchResult<T>

    /** There is no such encounter, or it is someone else's */
    data object NotFound : CatchResult<Nothing>
    data object AlreadyUsed : CatchResult<Nothing>
    data object Expired : CatchResult<Nothing>
}

/**
 * What catching gave an account: [copy] is null when it was not kept, and [quantity] is how many of
 * its species there are. [balance] is after [heldItem], the item it held, which [earned] leaves out.
 */
data class AccountCatch(
    val copy: PokemonCopy?,
    val quantity: Int,
    val earned: Earnings,
    val balance: Money,
    val reputationGained: Int,
    val reputation: ReputationState,
    val heldItem: ItemGain?,
    val boost: ReputationBoost?,
)

/** A wild Pokémon a user has just met: whether its copy is [ranked], and the item it holds, if any */
data class WildMeeting(val pokemon: NewPokemon, val ranked: Boolean, val heldItem: String?)

/**
 * A new wild Pokémon for that user, by their reputation, with the berry they have working at [now] and
 * the upgrades of [shop] they own, of that [level] or of any they can meet, as they are in that [place].
 * [species] is the one the whistle calls. Inside a transaction only.
 */
fun meetWild(
    userId: Long,
    now: Instant,
    random: Random,
    level: Int? = null,
    place: WildPlace = WildPlace(),
    shop: ShinyCatalog,
    species: Int? = null,
): WildMeeting {
    // An admin with "always shiny" on gets a shiny copy that counts for no ranking
    val forced = catchesAlwaysShiny(userId)
    val berries = activeBerriesOf(userId, now).map { it.berry }
    val limits = wildLimits(reputationOf(userId).level)
    val boosts = shop.wildBoostsOf(userId, place.zone).copy(species = species)
    val wild = generateWild(limits, berries, uniqueOwnedBy(userId), forced, random, level, place, boosts)
    return WildMeeting(wild, ranked = !forced, WildHeldItems.roll(wild.pokemonId, random, boosts.itemMultiplier))
}

/**
 * What keeping a Pokémon just caught did: [reputationGained] is 0 and nothing is [earned] when it was a
 * unique one already owned. What was paid for [heldItem] is not in [earned].
 */
data class KeptCatch(
    val copy: PokemonCopy?,
    val quantity: Int,
    val reputationGained: Int,
    val reputation: ReputationState,
    val heldItem: ItemGain?,
    val earned: Earnings,
    val boost: ReputationBoost?,
)

/**
 * Keeps [pokemon], caught with [ball], if there is room, and gives its item, its reputation and the
 * money of the capture either way; a unique one the user already has gives nothing. A capture raises the
 * story streak, and its points count with the streak after it. Inside a transaction only.
 */
fun keepCatch(
    userId: Long,
    pokemon: NewPokemon,
    ranked: Boolean,
    heldItem: String?,
    prices: PriceList,
    now: Instant,
    ball: String?,
    fame: Int,
): KeptCatch {
    val saved = addCopy(userId, pokemon, countsForRanking = ranked)
    val counts = saved.added || saved.full
    if (counts) chainCapture(userId, pokemon.pokemonId)
    val item = heldItem?.takeIf { counts }?.let { gainItem(userId, it, prices) }
    val copy = saved.copyId?.let { copiesWithIds(userId, listOf(it)).single() }
    val boost = if (counts) captureBoost(raiseStoryStreak(userId)) else null
    val gained = boost?.let { capturePoints(rarityOf(pokemon.pokemonId), it, fame) } ?: 0
    if (counts) {
        countMission(userId, WeeklyMission.CATCHES, now)
        settleSpeciesTokens(userId, now)
    }
    val reputation = if (counts) awardReputation(userId, gained) else reputationOf(userId)
    val earned = if (counts) payCapture(userId, pokemon.pokemonId, pokemon.shiny, now, ball).first else Earnings.NONE
    return KeptCatch(copy, saved.quantity, gained, reputation, item, earned, boost)
}

/** The wild Pokémon the server generated, each caught at most once. */
class EncounterRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
    private val shop: ShinyCatalog = ShinyCatalog.load(),
) {
    /** A new wild Pokémon for that user, with the berry they have working. */
    suspend fun meet(userId: Long): Encounter = query {
        val met = meetWild(userId, clock.instant(), random, shop = shop)
        // What it holds is not told until it is caught
        add(userId, null, met.pokemon, met.ranked, met.heldItem)
    }

    /** A new wild Pokémon for a visitor, whose browser goes by [guestId]. They have no berries. */
    suspend fun meetGuest(guestId: UUID): Encounter = query {
        add(null, guestId, generateWild(GUEST_WILD_LIMITS, emptyList(), random = random), ranked = true)
    }

    /**
     * Keeps the Pokémon of that encounter, if there is room, and pays for it either way. A unique one
     * the user already has is neither kept nor paid. The item it held goes to the bag with the pay, or
     * is paid at the [prices] of now when the user already has it.
     */
    suspend fun catch(
        userId: Long,
        encounterId: UUID,
        prices: PriceList,
        ball: String? = null,
    ): CatchResult<AccountCatch> = query {
        use(encounterId, { it[Encounters.userId] == userId }) { pokemon, row ->
            val ranked = row[Encounters.ranked]
            val kept = keepCatch(userId, pokemon, ranked, row[Encounters.heldItem], prices, clock.instant(), ball, shop.fameOf(userId))
            AccountCatch(
                kept.copy,
                kept.quantity,
                kept.earned,
                walletOf(userId),
                kept.reputationGained,
                kept.reputation,
                kept.heldItem,
                kept.boost,
            )
        }
    }

    /** Uses up a visitor's encounter, whose Pokémon their browser keeps. */
    suspend fun catchGuest(guestId: UUID, encounterId: UUID): CatchResult<NewPokemon> = query {
        use(encounterId, { it[Encounters.guestId] == guestId }) { pokemon, _ -> pokemon }
    }

    private fun add(
        userId: Long?,
        guestId: UUID?,
        pokemon: NewPokemon,
        ranked: Boolean,
        heldItem: String? = null,
    ): Encounter {
        // Two requests of the same owner at once take turns, until the transaction ends
        val owner = (userId ?: guestId).hashCode()
        TransactionManager.current().exec("SELECT pg_advisory_xact_lock($ENCOUNTER_LOCK, $owner)") {}
        val now = clock.instant()
        Encounters.deleteWhere { Encounters.createdAt less now.minus(ENCOUNTER_KEPT) }
        // One waits at a time, so nobody meets many and catches only the best
        Encounters.deleteWhere {
            val own = if (userId != null) Encounters.userId eq userId else Encounters.guestId eq guestId
            own and Encounters.usedAt.isNull()
        }
        val id = UUID.randomUUID()
        Encounters.insert {
            it[Encounters.id] = id
            it[Encounters.userId] = userId
            it[Encounters.guestId] = guestId
            it[Encounters.pokemon] = Json.encodeToString(pokemon)
            it[Encounters.ranked] = ranked
            it[Encounters.heldItem] = heldItem
            it[createdAt] = now
        }
        return Encounter(id, pokemon)
    }

    /** Marks the encounter used and runs [block], its row locked so it cannot be caught twice. */
    private fun <T> use(
        encounterId: UUID,
        owns: (ResultRow) -> Boolean,
        block: (NewPokemon, ResultRow) -> T,
    ): CatchResult<T> {
        val row = Encounters
            .select(
                Encounters.userId,
                Encounters.guestId,
                Encounters.pokemon,
                Encounters.ranked,
                Encounters.heldItem,
                Encounters.createdAt,
                Encounters.usedAt,
            )
            .where { Encounters.id eq encounterId }
            .forUpdate()
            .singleOrNull()
        val now = clock.instant()
        return when {
            row == null || !owns(row) -> CatchResult.NotFound
            row[Encounters.usedAt] != null -> CatchResult.AlreadyUsed
            !now.isBefore(row[Encounters.createdAt].plus(ENCOUNTER_DURATION)) -> CatchResult.Expired
            else -> {
                Encounters.update({ Encounters.id eq encounterId }) { it[usedAt] = now }
                CatchResult.Caught(block(Json.decodeFromString(row[Encounters.pokemon]), row))
            }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
