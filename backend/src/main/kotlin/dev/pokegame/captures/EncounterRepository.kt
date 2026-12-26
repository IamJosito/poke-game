package dev.pokegame.captures

import dev.pokegame.database.InstantColumnType
import dev.pokegame.items.ItemGain
import dev.pokegame.items.WildHeldItems
import dev.pokegame.items.gainItem
import dev.pokegame.prices.PriceList
import dev.pokegame.reputation.ReputationState
import dev.pokegame.reputation.awardReputation
import dev.pokegame.reputation.capturePoints
import dev.pokegame.reputation.raiseStoryStreak
import dev.pokegame.reputation.reputationOf
import dev.pokegame.shop.activeBerryOf
import dev.pokegame.users.catchesAlwaysShiny
import dev.pokegame.wallet.Berry
import dev.pokegame.wallet.Earnings
import dev.pokegame.wallet.Money
import dev.pokegame.wallet.payStoryCapture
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
)

/** The wild Pokémon the server generated, each caught at most once. */
class EncounterRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val random: Random = Random.Default,
) {
    /** A new wild Pokémon for that user, with the berry they have working. */
    suspend fun meet(userId: Long): Encounter = query {
        // An admin with "always shiny" on gets a shiny copy that counts for no ranking
        val forced = catchesAlwaysShiny(userId)
        val berry = activeBerryOf(userId, clock.instant())?.berry
        val wild = generateWild(wildLimits(reputationOf(userId).level), berry, uniqueOwnedBy(userId), forced, random)
        // It is not told until the Pokémon is caught
        add(userId, null, wild, ranked = !forced, WildHeldItems.roll(wild.pokemonId, random))
    }

    /** A new wild Pokémon for a visitor, whose [berry] and [excluded] species their wallet says. */
    suspend fun meetGuest(walletId: UUID, berry: Berry?, excluded: Set<Int>): Encounter = query {
        add(null, walletId, generateWild(GUEST_WILD_LIMITS, berry, excluded, random = random), ranked = true)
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
            val saved = addCopy(userId, pokemon, countsForRanking = row[Encounters.ranked])
            val paid = saved.added || saved.full
            val earned = if (paid) {
                payStoryCapture(userId, pokemon.pokemonId, pokemon.shiny, clock.instant(), ball).first
            } else {
                Earnings.NONE
            }
            val heldItem = row[Encounters.heldItem]?.takeIf { paid }?.let { gainItem(userId, it, prices) }
            val copy = saved.copyId?.let { copiesWithIds(userId, listOf(it)).single() }
            // A capture that paid raises the story streak, and its points count with the streak after it
            val gained = if (paid) capturePoints(rarityOf(pokemon.pokemonId), raiseStoryStreak(userId)) else 0
            val reputation = if (paid) awardReputation(userId, gained) else reputationOf(userId)
            AccountCatch(copy, saved.quantity, earned, walletOf(userId), gained, reputation, heldItem)
        }
    }

    /** Uses up a visitor's encounter, whose Pokémon their browser keeps. */
    suspend fun catchGuest(walletId: UUID, encounterId: UUID): CatchResult<NewPokemon> = query {
        use(encounterId, { it[Encounters.guestId] == walletId }) { pokemon, _ -> pokemon }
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
