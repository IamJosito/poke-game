package dev.pokegame.friends

import dev.pokegame.battle.AWAITING_THEIR_POKEMON
import dev.pokegame.battle.REWARD_ITEMS
import dev.pokegame.battle.battleTeam
import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.randomGender
import dev.pokegame.captures.Training
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.inList
import org.jetbrains.exposed.v1.core.vendors.ForUpdateOption
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.batchInsert
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insert
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** How many teams for the even battles a user can save. */
const val MAX_FRIEND_TEAMS = 8

/** How many Pokémon each of those teams has. */
const val FRIEND_TEAM_SIZE = 3

private object FriendTeams : Table("friend_teams") {
    val id = long("id").autoIncrement()
    val userId = long("user_id")

    override val primaryKey = PrimaryKey(id)
}

private object FriendTeamPokemon : Table("friend_team_pokemon") {
    val teamId = long("team_id")
    val position = integer("position")
    val pokemonId = integer("pokemon_id")
    val shiny = bool("shiny")
    val nature = varchar("nature", 16)
    val ability = varchar("ability", 32)
    val hpPoints = integer("hp_points")
    val attackPoints = integer("attack_points")
    val defensePoints = integer("defense_points")
    val specialAttackPoints = integer("special_attack_points")
    val specialDefensePoints = integer("special_defense_points")
    val speedPoints = integer("speed_points")
    val moves = varchar("moves", 160)
    val heldItem = varchar("held_item", 32).nullable()

    override val primaryKey = PrimaryKey(teamId, position)
}

/** A Pokémon of a team: any species and item, had or not, set up as in the training zone. */
data class TeamPokemon(
    val pokemonId: Int,
    val shiny: Boolean,
    val training: Training,
    val heldItem: String? = null,
)

/**
 * Whether [id] can be held in an even battle: any item but those that would do nothing there, as their
 * Pokémon has not come yet or they only change what a battle gives.
 */
internal fun isEvenItem(id: String): Boolean =
    HeldItemCatalog.item(id) != null && id !in AWAITING_THEIR_POKEMON && id !in REWARD_ITEMS

/** A saved team; the first of its [pokemon] gives it its name in the app. */
data class FriendTeam(val id: Long, val pokemon: List<TeamPokemon>)

/** The level of every Pokémon in the even battles. */
const val EVEN_LEVEL = 50

private fun TeamPokemon.toBattle() = NewPokemon(
    pokemonId,
    shiny,
    EVEN_LEVEL,
    training.nature,
    training.ability,
    randomGender(pokemonId),
    training.moves,
    points = training.points,
    heldItem = heldItem,
)

/** The teams for the even battles. Every call only sees and changes the teams of its user. */
class FriendTeamRepository(private val database: Database) {
    /** The teams of [userId], the oldest first. */
    suspend fun teams(userId: Long): List<FriendTeam> = query {
        val ids = FriendTeams
            .select(FriendTeams.id)
            .where { FriendTeams.userId eq userId }
            .orderBy(FriendTeams.id, SortOrder.ASC)
            .map { it[FriendTeams.id] }
        if (ids.isEmpty()) return@query emptyList()
        val pokemon = FriendTeamPokemon
            .selectAll()
            .where { FriendTeamPokemon.teamId inList ids }
            .orderBy(FriendTeamPokemon.position, SortOrder.ASC)
            .groupBy({ it[FriendTeamPokemon.teamId] }) {
                TeamPokemon(
                    it[FriendTeamPokemon.pokemonId],
                    it[FriendTeamPokemon.shiny],
                    Training(
                        StatBlock(
                            it[FriendTeamPokemon.hpPoints],
                            it[FriendTeamPokemon.attackPoints],
                            it[FriendTeamPokemon.defensePoints],
                            it[FriendTeamPokemon.specialAttackPoints],
                            it[FriendTeamPokemon.specialDefensePoints],
                            it[FriendTeamPokemon.speedPoints],
                        ),
                        it[FriendTeamPokemon.moves].split(","),
                        it[FriendTeamPokemon.nature],
                        it[FriendTeamPokemon.ability],
                    ),
                    // One that is no longer allowed is as if it was not there, and goes away on saving the team
                    it[FriendTeamPokemon.heldItem]?.takeIf(::isEvenItem),
                )
            }
        ids.map { FriendTeam(it, pokemon.getValue(it)) }
    }

    /**
     * The Pokémon [userId] fights a friend with: their team or, in an even battle, the saved one
     * with [teamId]. Empty when they have none.
     */
    suspend fun forBattle(userId: Long, mode: FriendBattleMode, teamId: Long?): List<NewPokemon> = when (mode) {
        FriendBattleMode.NORMAL -> query { battleTeam(userId) }
        FriendBattleMode.EVEN -> teams(userId).find { it.id == teamId }?.pokemon.orEmpty().map { it.toBattle() }
    }

    /** Saves another team, or answers null when there is no room for it. */
    suspend fun create(userId: Long, pokemon: List<TeamPokemon>): FriendTeam? = query {
        lock(userId)
        val saved = FriendTeams.select(FriendTeams.id).where { FriendTeams.userId eq userId }.count()
        if (saved >= MAX_FRIEND_TEAMS) return@query null
        val id = FriendTeams.insert { it[FriendTeams.userId] = userId }[FriendTeams.id]
        write(id, pokemon)
        FriendTeam(id, pokemon)
    }

    /** Changes the Pokémon of a team; null when [userId] has no such team. */
    suspend fun replace(userId: Long, teamId: Long, pokemon: List<TeamPokemon>): FriendTeam? = query {
        lock(userId)
        val exists = FriendTeams
            .select(FriendTeams.id)
            .where { (FriendTeams.id eq teamId) and (FriendTeams.userId eq userId) }
            .any()
        if (!exists) return@query null
        FriendTeamPokemon.deleteWhere { FriendTeamPokemon.teamId eq teamId }
        write(teamId, pokemon)
        FriendTeam(teamId, pokemon)
    }

    /** False when [userId] has no such team. */
    suspend fun delete(userId: Long, teamId: Long): Boolean = query {
        lock(userId)
        FriendTeams.deleteWhere { (FriendTeams.id eq teamId) and (FriendTeams.userId eq userId) } > 0
    }

    private fun write(id: Long, pokemon: List<TeamPokemon>) {
        FriendTeamPokemon.batchInsert(pokemon.withIndex()) { (index, member) ->
            val (points, moves, nature, ability) = member.training
            this[FriendTeamPokemon.teamId] = id
            this[FriendTeamPokemon.position] = index
            this[FriendTeamPokemon.pokemonId] = member.pokemonId
            this[FriendTeamPokemon.shiny] = member.shiny
            this[FriendTeamPokemon.nature] = nature
            this[FriendTeamPokemon.ability] = ability
            this[FriendTeamPokemon.hpPoints] = points.hp
            this[FriendTeamPokemon.attackPoints] = points.attack
            this[FriendTeamPokemon.defensePoints] = points.defense
            this[FriendTeamPokemon.specialAttackPoints] = points.specialAttack
            this[FriendTeamPokemon.specialDefensePoints] = points.specialDefense
            this[FriendTeamPokemon.speedPoints] = points.speed
            this[FriendTeamPokemon.moves] = moves.joinToString(",")
            this[FriendTeamPokemon.heldItem] = member.heldItem
        }
    }

    /** One change of the teams of a user at a time, so two at once cannot pass the limit. */
    private fun lock(userId: Long) {
        Users
            .select(Users.id)
            .where { Users.id eq userId }
            .forUpdate(ForUpdateOption.PostgreSQL.ForNoKeyUpdate())
            .toList()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
