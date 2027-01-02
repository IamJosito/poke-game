package dev.pokegame.admin

import dev.pokegame.battle.dropBattle
import dev.pokegame.captures.forgetSavedTeams
import dev.pokegame.captures.AddedCopies
import dev.pokegame.captures.NewCopies
import dev.pokegame.captures.PokemonDetails
import dev.pokegame.captures.UNIQUE_POKEMON
import dev.pokegame.captures.freePositions
import dev.pokegame.captures.givenLevel
import dev.pokegame.captures.quantityOf
import dev.pokegame.captures.addCopies
import dev.pokegame.captures.releaseAllCopies
import dev.pokegame.captures.removeCopies
import dev.pokegame.challenge.forgetWeeklyChallenge
import dev.pokegame.daycare.clearDaycare
import dev.pokegame.friends.cancelOffersOf
import dev.pokegame.gyms.dropLeagueRun
import dev.pokegame.idle.dismissWorkers
import dev.pokegame.idle.resetMine
import dev.pokegame.reputation.forgetStreakShields
import dev.pokegame.shinyshop.forgetBattleUpgrades
import dev.pokegame.shinyshop.forgetShinyUpgrades
import dev.pokegame.tokens.forgetShinyTokens
import dev.pokegame.shinyshop.forgetWildUpgrades
import dev.pokegame.tokens.forgetShinyTokens
import dev.pokegame.starter.forgetStarter
import dev.pokegame.items.ownedObjectsOf
import dev.pokegame.database.InstantColumnType
import dev.pokegame.notices.NoticeHub
import dev.pokegame.notices.addGiftNotice
import dev.pokegame.notices.addResetNotice
import dev.pokegame.shop.changeItem as changeInventoryItem
import dev.pokegame.shop.clearHoldings
import dev.pokegame.shop.unlockAllCosmetics
import dev.pokegame.users.Role
import dev.pokegame.tournament.dropTournamentRun
import dev.pokegame.users.Users
import dev.pokegame.wallet.Applied
import dev.pokegame.wallet.Currency
import dev.pokegame.wallet.changeWallet
import dev.pokegame.wallet.emptyWallet
import dev.pokegame.workshop.dropSparkleThrows
import dev.pokegame.workshop.lockAllRecipes
import dev.pokegame.workshop.unlockAllRecipes
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.jetbrains.exposed.v1.core.Expression
import org.jetbrains.exposed.v1.core.LikePattern
import org.jetbrains.exposed.v1.core.Op
import org.jetbrains.exposed.v1.core.QueryBuilder
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.less
import org.jetbrains.exposed.v1.core.like
import org.jetbrains.exposed.v1.core.lowerCase
import org.jetbrains.exposed.v1.core.neq
import org.jetbrains.exposed.v1.core.or
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update
import java.time.Clock
import java.time.Instant

@Serializable
data class AdminUser(val id: Long, val username: String, val role: String)

data class UserPage(val users: List<AdminUser>, val total: Long)

enum class RoleChange { CHANGED, NOT_FOUND, TARGET_IS_ADMIN }

/** What an admin did, as the history shows it. */
enum class AdminAction {
    ROLE_CHANGED,
    ITEM_GIVEN,
    ITEM_REMOVED,
    MONEY_GIVEN,
    MONEY_REMOVED,
    POKEMON_ADDED,
    ALWAYS_SHINY_CHANGED,
    UNLOCKED_ALL,
    RESET_ALL,
    BATCH_GIVEN,
    BATCH_REMOVED,
    PRICE_CHANGED,
}

/** One line of a batch: what, and how many are asked for. */
sealed interface BatchResource {
    val quantity: Long

    /** A ball, a berry, a Workshop item or an item to hold */
    data class Item(val itemId: String, override val quantity: Long) : BatchResource

    data class Money(val currency: Currency, override val quantity: Long) : BatchResource

    /** [level] is null in a line that takes copies away, which takes them at any level */
    data class Pokemon(
        val pokemonId: Int,
        val shiny: Boolean,
        val level: Int?,
        override val quantity: Long,
        val details: PokemonDetails = PokemonDetails(),
    ) : BatchResource {
        /** The same Pokémon with nothing to hold */
        fun withoutItem() = copy(details = details.copy(heldItem = null))

        /** The copies to give; only for a line that has a level */
        fun toNewCopies() = NewCopies(pokemonId, shiny, checkNotNull(level), quantity.toInt(), details)
    }

    /** The line as the API, the notice and the history write it, with [amount] as its quantity. */
    fun toJson(amount: Long): JsonObject = buildJsonObject {
        when (this@BatchResource) {
            is Item -> put("itemId", itemId)
            is Money -> put("currency", currency.id)
            is Pokemon -> {
                put("pokemonId", pokemonId)
                put("shiny", shiny)
                level?.let { put("level", it) }
                details.experience?.let { put("experience", it) }
                details.gender?.let { put("gender", it) }
                details.nickname?.let { put("nickname", it) }
                details.nature?.let { put("nature", it) }
                details.ability?.let { put("ability", it) }
                details.moves?.let { list -> put("moves", JsonArray(list.map { JsonPrimitive(it) })) }
                details.points?.let { list -> put("points", JsonArray(list.map { JsonPrimitive(it) })) }
                details.heldItem?.let { put("heldItem", it) }
            }
        }
        put("quantity", amount)
    }
}

/**
 * How many of a line really changed hands. With [heldItemSkipped] the Pokémon came without the item
 * it was to hold, as the account already had it.
 */
data class BatchLine(val resource: BatchResource, val applied: Long, val heldItemSkipped: Boolean = false) {
    /** What was really given or taken, for the history and the notices */
    fun appliedJson(): JsonObject {
        val given = if (heldItemSkipped && resource is BatchResource.Pokemon) resource.withoutItem() else resource
        return given.toJson(applied)
    }
}

/** The last batch sent to an account. [targetId] is null once the account is deleted. */
@Serializable
data class SentBatch(
    val targetId: Long?,
    val targetName: String,
    val operation: String,
    val resourceCount: Int,
    val createdAt: String,
)

/** What happened when an admin acted on an account. Nothing changed unless it is [Done]. */
sealed interface AdminOutcome<out T> {
    data class Done<T>(val value: T) : AdminOutcome<T>
    data object NotFound : AdminOutcome<Nothing>

    /** The account is another admin's, which no admin can change */
    data object TargetIsAdmin : AdminOutcome<Nothing>

    /** The account already has that legendary */
    data object AlreadyOwned : AdminOutcome<Nothing>

    /** There is no room left in the Boxes of the account */
    data object BoxesFull : AdminOutcome<Nothing>

    /** The account already has the item the Pokémon was to hold, and there is only one */
    data object ItemOwned : AdminOutcome<Nothing>
}

/**
 * A line of the history: who did what to whom, and when. [details] depend on the action.
 * [targetName] is null when it was done to no account, as a price change.
 */
data class HistoryEntry(
    val id: Long,
    val createdAt: String,
    val adminName: String,
    val targetName: String?,
    val action: String,
    val details: JsonObject,
)

/** A page of the history, newest first; [nextBefore] asks for the next one, null on the last. */
data class HistoryPage(val entries: List<HistoryEntry>, val nextBefore: Long?)

private object AdminAuditLog : Table("admin_audit_log") {
    val id = long("id").autoIncrement()
    val adminId = long("admin_id").nullable()
    val adminName = varchar("admin_name", 30)
    val targetId = long("target_id").nullable()
    val targetName = varchar("target_name", 30).nullable()
    val action = varchar("action", 32)
    val details = text("details")
    val createdAt = registerColumn("created_at", InstantColumnType())

    override val primaryKey = PrimaryKey(id)
}

/**
 * Writes a price change in the history, which is done to no account. Inside a transaction only.
 */
fun logPriceChange(adminId: Long, details: JsonObject, at: Instant) {
    val name = Users.select(Users.username).where { Users.id eq adminId }.single()[Users.username]
    AdminAuditLog.insert {
        it[AdminAuditLog.adminId] = adminId
        it[adminName] = name
        it[targetId] = null
        it[targetName] = null
        it[action] = AdminAction.PRICE_CHANGED.name
        it[AdminAuditLog.details] = details.toString()
        it[createdAt] = at
    }
}

/**
 * The notices the target of an admin change gets, written in its transaction. Nothing an admin
 * does to their own account makes a notice.
 */
private class TargetNotices(private val adminId: Long, private val targetId: Long, private val clock: Clock) {
    /** Whether a notice was written, to send it after the commit. */
    var added = false
        private set

    /** What was really given, as `{"itemId", "quantity"}`, `{"currency", "quantity"}` or `{"pokemonId", "shiny"}`, with `"heldItem"` when it holds one. */
    fun gift(details: JsonObject) {
        if (adminId == targetId) return
        addGiftNotice(targetId, details, clock.instant())
        added = true
    }

    fun resetNotice() {
        if (adminId == targetId) return
        addResetNotice(targetId, clock.instant())
        added = true
    }
}

/** An account an admin acts as or on. */
private class Party(val id: Long, val name: String, val role: Role)

/**
 * The admin panel's reads and changes. Each change and its line of the history are written in the
 * same transaction, and so is the notice the target gets for a gift or a reset, which [notices]
 * sends only after the commit. [clock] dates the history and the notices.
 */
class AdminRepository(
    private val database: Database,
    private val clock: Clock = Clock.systemUTC(),
    private val notices: NoticeHub = NoticeHub(),
) {
    /**
     * The accounts whose username contains [search], regardless of case, sorted by username with
     * the account of [selfId] first, so admins always find their own.
     */
    suspend fun users(selfId: Long, search: String, offset: Long, limit: Int): UserPage = query {
        val matches = if (search.isEmpty()) Op.TRUE else Users.username.lowerCase() like contains(search)
        val total = Users.select(Users.id).where { matches }.count()
        val users = Users
            .select(Users.id, Users.username, Users.role)
            .where { matches }
            // false sorts before true, so the own account comes first
            .orderBy(Users.id neq selfId to SortOrder.ASC, UsernameInCodeOrder to SortOrder.ASC)
            .limit(limit)
            .offset(offset)
            .map { AdminUser(it[Users.id], it[Users.username], Role.of(it[Users.role]).name) }
        UserPage(users, total)
    }

    /** Switches an account between USER and TESTER; an ADMIN is only changed from the database. */
    suspend fun changeRole(adminId: Long, targetId: Long, role: Role): RoleChange = query {
        require(role != Role.ADMIN) { "ADMIN is only given from the database" }
        val parties = lockParties(adminId, targetId)
        val admin = parties.getValue(adminId)
        val target = parties[targetId]
        when {
            target == null -> RoleChange.NOT_FOUND
            target.role == Role.ADMIN -> RoleChange.TARGET_IS_ADMIN
            else -> {
                if (target.role != role) {
                    Users.update({ Users.id eq targetId }) { it[Users.role] = role.name }
                    log(admin, target, AdminAction.ROLE_CHANGED, buildJsonObject { put("role", role.name) })
                }
                RoleChange.CHANGED
            }
        }
    }

    /** Gives or takes a ball, a berry, a Workshop item or an item to hold: [Applied] says how many really changed hands. */
    suspend fun changeItem(adminId: Long, targetId: Long, itemId: String, quantity: Int, give: Boolean) =
        onTarget(adminId, targetId) { admin, target ->
            val applied = changeInventoryItem(target.id, itemId, quantity, give)
            if (applied.applied > 0) {
                val action = if (give) AdminAction.ITEM_GIVEN else AdminAction.ITEM_REMOVED
                log(admin, target, action, buildJsonObject {
                    put("itemId", itemId)
                    put("quantity", applied.applied)
                })
                if (give) gift(buildJsonObject {
                    put("itemId", itemId)
                    put("quantity", applied.applied)
                })
            }
            AdminOutcome.Done(applied)
        }

    /** Gives or takes money: [Applied] says how much really changed hands. */
    suspend fun changeMoney(adminId: Long, targetId: Long, currency: Currency, quantity: Long, give: Boolean) =
        onTarget(adminId, targetId) { admin, target ->
            val applied: Applied = changeWallet(target.id, currency, quantity, give)
            if (applied.applied > 0) {
                val action = if (give) AdminAction.MONEY_GIVEN else AdminAction.MONEY_REMOVED
                log(admin, target, action, buildJsonObject {
                    put("currency", currency.id)
                    put("quantity", applied.applied)
                })
                if (give) gift(buildJsonObject {
                    put("currency", currency.id)
                    put("quantity", applied.applied)
                })
            }
            AdminOutcome.Done(applied)
        }

    /**
     * Gives a copy at [level], or at the lowest one of the species when it is below, in the first free
     * slot. It pays nothing and counts for the rankings.
     */
    suspend fun addPokemon(
        adminId: Long,
        targetId: Long,
        pokemonId: Int,
        level: Int,
        shiny: Boolean,
        quantity: Int = 1,
        details: PokemonDetails = PokemonDetails(),
    ): AdminOutcome<Unit> = onTarget(adminId, targetId) { admin, target ->
        val line = BatchResource.Pokemon(pokemonId, shiny, level, quantity.toLong(), details)
        val unique = pokemonId in UNIQUE_POKEMON
        if (unique && quantityOf(target.id, pokemonId) > 0) return@onTarget AdminOutcome.AlreadyOwned
        if (freePositions(target.id).size < (if (unique) 1 else quantity)) return@onTarget AdminOutcome.BoxesFull
        val item = details.heldItem
        if (item != null && item in ownedObjectsOf(target.id)) return@onTarget AdminOutcome.ItemOwned
        addCopies(target.id, listOf(line.toNewCopies()))
        log(admin, target, AdminAction.POKEMON_ADDED, line.toJson(line.quantity).let {
            JsonObject(it + ("level" to JsonPrimitive(givenLevel(pokemonId, level))))
        })
        gift(buildJsonObject {
            put("pokemonId", pokemonId)
            put("shiny", shiny)
            item?.let { put("heldItem", it) }
        })
        AdminOutcome.Done(Unit)
    }

    /**
     * Gives or takes every line of a batch at once, as much of each as fits or as there is. The
     * history gets one line and the target one gift, both with what really changed hands.
     */
    suspend fun changeBatch(adminId: Long, targetId: Long, resources: List<BatchResource>, give: Boolean) =
        onTarget(adminId, targetId) { admin, target ->
            AdminOutcome.Done(applyBatch(admin, target, resources, give))
        }

    /**
     * Gives [userId] the lines [claim] returns, like [changeBatch] on the own account. [claim] runs
     * first, in the same transaction and with the account locked, so what it takes and what is given
     * are saved together. Nothing is given when it returns null.
     */
    suspend fun claimBatch(userId: Long, claim: () -> List<BatchResource>?): List<BatchLine>? = query {
        val user = lockParties(userId, userId).getValue(userId)
        claim()?.let { TargetNotices(userId, userId, clock).applyBatch(user, user, it, give = true) }
    }

    private fun TargetNotices.applyBatch(
        admin: Party,
        target: Party,
        resources: List<BatchResource>,
        give: Boolean,
    ): List<BatchLine> {
        val pokemon = resources.filterIsInstance<BatchResource.Pokemon>()
        val pokemonApplied: List<AddedCopies> = if (give) {
            addCopies(target.id, pokemon.map { it.toNewCopies() })
        } else {
            pokemon.map { AddedCopies(removeCopies(target.id, it.pokemonId, it.shiny, it.quantity.toInt())) }
        }
        val copies = pokemon.zip(pokemonApplied).toMap()
        val lines = resources.map { resource ->
            val applied = when (resource) {
                is BatchResource.Item ->
                    changeInventoryItem(target.id, resource.itemId, resource.quantity.toInt(), give).applied
                is BatchResource.Money ->
                    changeWallet(target.id, resource.currency, resource.quantity, give).applied
                is BatchResource.Pokemon -> copies.getValue(resource).count.toLong()
            }
            BatchLine(resource, applied, copies[resource]?.heldItemSkipped == true)
        }

        val changed = lines.filter { it.applied > 0 }
        if (changed.isNotEmpty()) {
            val details = buildJsonObject {
                put("resources", JsonArray(changed.map { it.appliedJson() }))
            }
            log(admin, target, if (give) AdminAction.BATCH_GIVEN else AdminAction.BATCH_REMOVED, details)
            if (give) gift(details)
        }
        return lines
    }

    /** The last batch of each account, the newest first, at most [limit] accounts. */
    suspend fun sentBatches(limit: Int): List<SentBatch> = query {
        val batches = listOf(AdminAction.BATCH_GIVEN.name, AdminAction.BATCH_REMOVED.name)
        AdminAuditLog
            .select(
                AdminAuditLog.targetId,
                AdminAuditLog.targetName,
                AdminAuditLog.action,
                AdminAuditLog.details,
                AdminAuditLog.createdAt,
            )
            .where { AdminAuditLog.action inList batches }
            .orderBy(AdminAuditLog.createdAt to SortOrder.DESC, AdminAuditLog.id to SortOrder.DESC)
            // Enough to find that many different accounts without reading the whole history
            .limit(limit * BATCHES_READ_PER_ACCOUNT)
            .toList()
            .distinctBy { it[AdminAuditLog.targetId] ?: it[AdminAuditLog.targetName] }
            .take(limit)
            .map {
                val resources = Json.parseToJsonElement(it[AdminAuditLog.details]).jsonObject.getValue("resources")
                SentBatch(
                    it[AdminAuditLog.targetId],
                    checkNotNull(it[AdminAuditLog.targetName]) { "A batch always has a target" },
                    if (it[AdminAuditLog.action] == AdminAction.BATCH_GIVEN.name) "give" else "remove",
                    (resources as JsonArray).size,
                    it[AdminAuditLog.createdAt].toString(),
                )
            }
    }

    /**
     * Takes everything away: every copy (protected ones too), the inventory, the berry working,
     * the cosmetics bought and worn, the upgrades of the shiny shop and what they remember, its weekly challenge, the unlocked recipes, the mine and the money, and
     * turns "always shiny" off. The starter is asked for again. The trades and gifts waiting are cancelled, those of friends too. The Arcade ranking, the first capture bonuses already paid, the effects seen, the language and the
     * starter pack stay.
     */
    suspend fun reset(adminId: Long, targetId: Long): AdminOutcome<Unit> {
        var friends = emptySet<Long>()
        val outcome = onTarget(adminId, targetId) { admin, target ->
            friends = cancelOffersOf(target.id)
            dismissWorkers(target.id, clock.instant())
            resetMine(target.id)
            clearDaycare(target.id)
            releaseAllCopies(target.id)
            forgetStarter(target.id)
            forgetShinyUpgrades(target.id)
            forgetShinyTokens(target.id)
            forgetWeeklyChallenge(target.id)
            forgetStreakShields(target.id)
            forgetSavedTeams(target.id)
            forgetWildUpgrades(target.id)
            forgetBattleUpgrades(target.id)
            forgetShinyTokens(target.id)
            dropSparkleThrows(target.id)
            dropBattle(target.id)
            dropLeagueRun(target.id)
            dropTournamentRun(target.id)
            clearHoldings(target.id)
            lockAllRecipes(target.id)
            emptyWallet(target.id)
            Users.update({ Users.id eq target.id }) { it[alwaysShiny] = false }
            log(admin, target, AdminAction.RESET_ALL, JsonObject(emptyMap()))
            resetNotice()
            AdminOutcome.Done(Unit)
        }
        if (friends.isNotEmpty()) notices.friendsChanged(targetId, *friends.toLongArray())
        return outcome
    }

    /** Turns "always shiny" on or off for the admin's own account. */
    suspend fun setAlwaysShiny(adminId: Long, enabled: Boolean): Unit = query {
        val admin = lockParties(adminId, adminId).getValue(adminId)
        Users.update({ Users.id eq adminId }) { it[alwaysShiny] = enabled }
        log(admin, admin, AdminAction.ALWAYS_SHINY_CHANGED, buildJsonObject { put("enabled", enabled) })
    }

    /**
     * Gives the admin's own account every paid design, theme, sound style and character, and
     * unlocks every recipe without giving its item.
     */
    suspend fun unlockAll(adminId: Long): Unit = query {
        val admin = lockParties(adminId, adminId).getValue(adminId)
        unlockAllCosmetics(adminId)
        unlockAllRecipes(adminId)
        log(admin, admin, AdminAction.UNLOCKED_ALL, JsonObject(emptyMap()))
    }

    /**
     * The history, newest first, filtered by part of the admin's and the target's names regardless
     * of case. [before] is the id of the last entry of the page before.
     */
    suspend fun history(adminName: String, targetName: String, before: Long?, limit: Int): HistoryPage = query {
        var where: Op<Boolean> = Op.TRUE
        if (adminName.isNotEmpty()) where = where and (AdminAuditLog.adminName.lowerCase() like contains(adminName))
        if (targetName.isNotEmpty()) where = where and (AdminAuditLog.targetName.lowerCase() like contains(targetName))
        if (before != null) {
            val cursor = AdminAuditLog.select(AdminAuditLog.createdAt).where { AdminAuditLog.id eq before }.singleOrNull()
                ?: return@query HistoryPage(emptyList(), null)
            val at = cursor[AdminAuditLog.createdAt]
            where = where and (
                (AdminAuditLog.createdAt less at) or ((AdminAuditLog.createdAt eq at) and (AdminAuditLog.id less before))
                )
        }
        val rows = AdminAuditLog
            .select(
                AdminAuditLog.id,
                AdminAuditLog.adminName,
                AdminAuditLog.targetName,
                AdminAuditLog.action,
                AdminAuditLog.details,
                AdminAuditLog.createdAt,
            )
            .where { where }
            .orderBy(AdminAuditLog.createdAt to SortOrder.DESC, AdminAuditLog.id to SortOrder.DESC)
            .limit(limit + 1)
            .map {
                HistoryEntry(
                    it[AdminAuditLog.id],
                    it[AdminAuditLog.createdAt].toString(),
                    it[AdminAuditLog.adminName],
                    it[AdminAuditLog.targetName],
                    it[AdminAuditLog.action],
                    Json.parseToJsonElement(it[AdminAuditLog.details]).jsonObject,
                )
            }
        val page = rows.take(limit)
        HistoryPage(page, if (rows.size > limit) page.last().id else null)
    }

    /**
     * Runs [block] on the target, both accounts locked, unless the target does not exist or is
     * another admin. An admin can always act on their own account. The notices [block] adds are
     * sent once the transaction is committed.
     */
    private suspend fun <T> onTarget(
        adminId: Long,
        targetId: Long,
        block: TargetNotices.(admin: Party, target: Party) -> AdminOutcome<T>,
    ): AdminOutcome<T> {
        val notices = TargetNotices(adminId, targetId, clock)
        val outcome = query {
            val parties = lockParties(adminId, targetId)
            val admin = parties.getValue(adminId)
            val target = parties[targetId]
            when {
                target == null -> AdminOutcome.NotFound
                target.id != admin.id && target.role == Role.ADMIN -> AdminOutcome.TargetIsAdmin
                else -> notices.block(admin, target)
            }
        }
        if (notices.added) this.notices.notify(targetId)
        return outcome
    }

    /** Locks both accounts, always in the same order so two admins never wait for each other. */
    private fun lockParties(adminId: Long, targetId: Long): Map<Long, Party> = Users
        .select(Users.id, Users.username, Users.role)
        .where { Users.id inList setOf(adminId, targetId) }
        .orderBy(Users.id)
        .forUpdate()
        .associate { it[Users.id] to Party(it[Users.id], it[Users.username], Role.of(it[Users.role])) }

    private fun log(admin: Party, target: Party, action: AdminAction, details: JsonObject) {
        AdminAuditLog.insert {
            it[adminId] = admin.id
            it[adminName] = admin.name
            it[AdminAuditLog.targetId] = target.id
            it[targetName] = target.name
            it[AdminAuditLog.action] = action.name
            it[AdminAuditLog.details] = details.toString()
            it[createdAt] = clock.instant()
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}

private const val BATCHES_READ_PER_ACCOUNT = 10

/** Part of a name, regardless of case; `_` and `%` in it are matched as themselves. */
private fun contains(search: String) = LikePattern("%${escapeLike(search.lowercase())}%", '\\')

private fun escapeLike(text: String) = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")

/**
 * Lowercase username with byte-order collation, so the list is sorted the same on every server
 * (the default collation depends on the server's locale, e.g. whether `_` goes before `1`).
 */
private object UsernameInCodeOrder : Expression<String>() {
    override fun toQueryBuilder(queryBuilder: QueryBuilder) {
        queryBuilder.append("LOWER(users.username) COLLATE \"C\"")
    }
}
