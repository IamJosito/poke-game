package dev.pokegame.captures

import dev.pokegame.daycare.daycareCopiesOf
import dev.pokegame.shinyshop.hasShinyUpgrade
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

private object SavedTeams : Table("saved_teams") {
    val userId = long("user_id")
    val slot = integer("slot")
    val name = varchar("name", MAX_TEAM_NAME)
    val members = text("members")
    override val primaryKey = PrimaryKey(userId, slot)
}

/** The longest name of a saved team, in code points */
const val MAX_TEAM_NAME = 20

/** The upgrade of the shiny token shop that gives the saved teams */
const val SAVED_TEAMS_UPGRADE = "saved-teams"

/** A copy of a saved team, as it was when saved */
@Serializable
data class SavedMember(val copyId: Long, val pokemonId: Int, val shiny: Boolean, val nickname: String? = null)

/** Whether a member of a saved team can be used, and why not: released or sent, on the farm, at the daycare or with a friend */
enum class MemberState { AVAILABLE, GONE, WORKING, DAYCARE, RESERVED }

data class TeamMember(val member: SavedMember, val state: MemberState)

/** One saved team: [inUse] when the ones of it that can be used are the team, in that order. */
data class SavedTeam(val slot: Int, val name: String, val members: List<TeamMember>, val inUse: Boolean)

sealed interface SavedTeamResult {
    data class Done(val teams: List<SavedTeam>) : SavedTeamResult

    /** The user has not bought the upgrade */
    data object NotOwned : SavedTeamResult

    /** There is no team in that slot */
    data object NotFound : SavedTeamResult

    /** There is no team to save */
    data object NoTeam : SavedTeamResult

    /** A new team has to have a name */
    data object NameMissing : SavedTeamResult

    /** None of the Pokémon of the saved team can be used */
    data object NoneAvailable : SavedTeamResult

    /** The team could not be changed, for the reasons of any other change of it */
    data class Refused(val reason: TeamResult) : SavedTeamResult
}

/** Forgets the saved teams of the user, for the reset of an account. Inside a transaction only. */
fun forgetSavedTeams(userId: Long) {
    SavedTeams.deleteWhere { SavedTeams.userId eq userId }
}

/** Every change holds the user until it ends, as any other change of their team does. */
class SavedTeamRepository(private val database: Database) {
    suspend fun list(userId: Long): SavedTeamResult = owning(userId) { done(userId) }

    /** Saves the team in that [slot], over what was there. Without a [name] it keeps the one it had. */
    suspend fun save(userId: Long, slot: Int, name: String?): SavedTeamResult = owning(userId) {
        val team = teamCopies(userId)
        if (team.isEmpty()) return@owning SavedTeamResult.NoTeam
        val members = Json.encodeToString(team.map { SavedMember(it.id, it.pokemonId, it.shiny, it.nickname) })
        val kept = update(userId, slot) {
            it[SavedTeams.members] = members
            if (name != null) it[SavedTeams.name] = name
        }
        if (!kept) {
            if (name == null) return@owning SavedTeamResult.NameMissing
            SavedTeams.insert {
                it[SavedTeams.userId] = userId
                it[SavedTeams.slot] = slot
                it[SavedTeams.name] = name
                it[SavedTeams.members] = members
            }
        }
        done(userId)
    }

    suspend fun rename(userId: Long, slot: Int, name: String): SavedTeamResult = owning(userId) {
        if (update(userId, slot) { it[SavedTeams.name] = name }) done(userId) else SavedTeamResult.NotFound
    }

    /** Deletes the saved team; its Pokémon stay where they are. */
    suspend fun delete(userId: Long, slot: Int): SavedTeamResult = owning(userId) {
        val gone = SavedTeams.deleteWhere { (SavedTeams.userId eq userId) and (SavedTeams.slot eq slot) }
        if (gone == 0) SavedTeamResult.NotFound else done(userId)
    }

    /**
     * Makes the Pokémon of that saved team which can be used the team, as any other change of it: nothing changes
     * when none can, or when the ones leaving do not fit in the Boxes.
     */
    suspend fun use(userId: Long, slot: Int): SavedTeamResult = owning(userId) {
        val saved = savedTeams(userId).find { it.slot == slot } ?: return@owning SavedTeamResult.NotFound
        val available = saved.members.filter { it.state == MemberState.AVAILABLE }.map { it.member.copyId }
        if (available.isEmpty()) return@owning SavedTeamResult.NoneAvailable
        when (val result = changeTeam(userId, available, null)) {
            TeamResult.CHANGED -> done(userId)
            else -> SavedTeamResult.Refused(result)
        }
    }

    private fun update(
        userId: Long,
        slot: Int,
        set: SavedTeams.(org.jetbrains.exposed.v1.core.statements.UpdateStatement) -> Unit,
    ) = SavedTeams.update({ (SavedTeams.userId eq userId) and (SavedTeams.slot eq slot) }, body = set) > 0

    private fun done(userId: Long) = SavedTeamResult.Done(savedTeams(userId))

    /** The saved teams, by slot, with what can be used of each one now: one of a Pokémon shows it as it is. */
    private fun savedTeams(userId: Long): List<SavedTeam> {
        val rows = SavedTeams.selectAll().where { SavedTeams.userId eq userId }.orderBy(SavedTeams.slot to SortOrder.ASC)
            .map { Triple(it[SavedTeams.slot], it[SavedTeams.name], Json.decodeFromString<List<SavedMember>>(it[SavedTeams.members])) }
        if (rows.isEmpty()) return emptyList()
        val copies = copiesWithIds(userId, rows.flatMap { (_, _, members) -> members.map { it.copyId } })
            .associateBy { it.id }
        val team = teamCopies(userId).map { it.id }
        val parents = daycareCopiesOf(userId)
        return rows.map { (slot, name, saved) ->
            val members = saved.map { member ->
                val copy = copies[member.copyId] ?: return@map TeamMember(member, MemberState.GONE)
                val state = when {
                    // One already in the team stays in it whatever it does, as in any other change of the team
                    copy.teamSlot != null -> MemberState.AVAILABLE
                    copy.id in parents -> MemberState.DAYCARE
                    copy.working -> MemberState.WORKING
                    copy.reserved -> MemberState.RESERVED
                    else -> MemberState.AVAILABLE
                }
                TeamMember(SavedMember(copy.id, copy.pokemonId, copy.shiny, copy.nickname), state)
            }
            val usable = members.filter { it.state == MemberState.AVAILABLE }.map { it.member.copyId }
            SavedTeam(slot, name, members, usable == team)
        }
    }

    private suspend fun owning(userId: Long, block: () -> SavedTeamResult): SavedTeamResult =
        withContext(Dispatchers.IO) {
            transaction(database) {
                lockCopies(userId)
                if (hasShinyUpgrade(userId, SAVED_TEAMS_UPGRADE)) block() else SavedTeamResult.NotOwned
            }
        }
}
