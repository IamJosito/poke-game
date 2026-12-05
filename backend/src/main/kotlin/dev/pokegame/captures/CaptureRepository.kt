package dev.pokegame.captures

import dev.pokegame.users.Users
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

private object CapturedPokemons : Table("captured_pokemons") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
}

/**
 * Stand-in owner of every capture until login exists. Its password hash is not a valid
 * hash, so nobody can ever sign in as this user.
 */
private const val LOCAL_PLAYER = "local-player"

class CaptureRepository(private val database: Database) {
    suspend fun findAll(): List<Int> = query {
        val playerId = findLocalPlayerId() ?: return@query emptyList()

        CapturedPokemons
            .select(CapturedPokemons.pokemonId)
            .where { CapturedPokemons.userId eq playerId }
            .orderBy(CapturedPokemons.pokemonId, SortOrder.ASC)
            .map { it[CapturedPokemons.pokemonId] }
    }

    /** Returns false when the Pokémon was already captured. */
    suspend fun save(pokemonId: Int): Boolean = query {
        val playerId = findLocalPlayerId() ?: createLocalPlayer()

        CapturedPokemons.insertIgnore {
            it[userId] = playerId
            it[CapturedPokemons.pokemonId] = pokemonId
        }.insertedCount > 0
    }

    private fun findLocalPlayerId(): Long? = Users
        .select(Users.id)
        .where { Users.username eq LOCAL_PLAYER }
        .singleOrNull()
        ?.get(Users.id)

    private fun createLocalPlayer(): Long {
        // Ignores the conflict when a concurrent request created it first
        Users.insertIgnore {
            it[username] = LOCAL_PLAYER
            it[passwordHash] = "!"
        }
        return checkNotNull(findLocalPlayerId())
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
