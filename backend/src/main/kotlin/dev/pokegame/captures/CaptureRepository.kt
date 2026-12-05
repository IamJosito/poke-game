package dev.pokegame.captures

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

private object CapturedPokemons : Table("captured_pokemons") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
}

/** Every user has their own captures. */
class CaptureRepository(private val database: Database) {
    suspend fun findAll(userId: Long): List<Int> = query {
        CapturedPokemons
            .select(CapturedPokemons.pokemonId)
            .where { CapturedPokemons.userId eq userId }
            .orderBy(CapturedPokemons.pokemonId, SortOrder.ASC)
            .map { it[CapturedPokemons.pokemonId] }
    }

    /** Returns false when the user had already captured the Pokémon. */
    suspend fun save(userId: Long, pokemonId: Int): Boolean = query {
        CapturedPokemons.insertIgnore {
            it[CapturedPokemons.userId] = userId
            it[CapturedPokemons.pokemonId] = pokemonId
        }.insertedCount > 0
    }

    /** Does nothing when the user had not captured the Pokémon. */
    suspend fun delete(userId: Long, pokemonId: Int) {
        query {
            CapturedPokemons.deleteWhere {
                (CapturedPokemons.userId eq userId) and (CapturedPokemons.pokemonId eq pokemonId)
            }
        }
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
