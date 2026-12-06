package dev.pokegame.captures

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.SortOrder
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.and
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.core.greater
import org.jetbrains.exposed.v1.core.lessEq
import org.jetbrains.exposed.v1.core.minus
import org.jetbrains.exposed.v1.core.plus
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import org.jetbrains.exposed.v1.jdbc.update

/** First generation legendary and mythical Pokémon: a user can only have one of each. */
val UNIQUE_POKEMON = setOf(144, 145, 146, 150, 151)

private object CapturedPokemons : Table("captured_pokemons") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
    val quantity = integer("quantity")
}

/** How many copies of a species the user has. */
data class CaptureCount(val pokemonId: Int, val quantity: Int)

/** [added] is false when nothing changed because the user already had that unique Pokémon. */
data class SaveResult(val quantity: Int, val added: Boolean)

/** Every user has their own captures. */
class CaptureRepository(private val database: Database) {
    suspend fun findAll(userId: Long): List<CaptureCount> = query {
        CapturedPokemons
            .select(CapturedPokemons.pokemonId, CapturedPokemons.quantity)
            .where { CapturedPokemons.userId eq userId }
            .orderBy(CapturedPokemons.pokemonId, SortOrder.ASC)
            .map { CaptureCount(it[CapturedPokemons.pokemonId], it[CapturedPokemons.quantity]) }
    }

    /** Adds a copy, unless the Pokémon is unique and the user already has it. */
    suspend fun save(userId: Long, pokemonId: Int): SaveResult = query {
        val inserted = CapturedPokemons.insertIgnore {
            it[CapturedPokemons.userId] = userId
            it[CapturedPokemons.pokemonId] = pokemonId
        }.insertedCount > 0

        val added = inserted || (
            pokemonId !in UNIQUE_POKEMON &&
                CapturedPokemons.update({ owned(userId, pokemonId) }) {
                    it[quantity] = quantity + 1
                } > 0
            )
        SaveResult(quantityOf(userId, pokemonId), added)
    }

    /** Releases one copy and returns how many are left. Does nothing when there were none. */
    suspend fun release(userId: Long, pokemonId: Int): Int = query {
        val fewer = CapturedPokemons.update({ owned(userId, pokemonId) and (CapturedPokemons.quantity greater 1) }) {
            it[quantity] = quantity - 1
        }
        if (fewer == 0) {
            CapturedPokemons.deleteWhere {
                owned(userId, pokemonId) and (CapturedPokemons.quantity lessEq 1)
            }
        }
        quantityOf(userId, pokemonId)
    }

    private fun owned(userId: Long, pokemonId: Int) =
        (CapturedPokemons.userId eq userId) and (CapturedPokemons.pokemonId eq pokemonId)

    private fun quantityOf(userId: Long, pokemonId: Int): Int =
        CapturedPokemons
            .select(CapturedPokemons.quantity)
            .where { owned(userId, pokemonId) }
            .singleOrNull()
            ?.get(CapturedPokemons.quantity) ?: 0

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
