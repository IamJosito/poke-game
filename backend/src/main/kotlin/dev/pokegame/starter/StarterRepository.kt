package dev.pokegame.starter

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.SHINY_CHANCE
import dev.pokegame.captures.addStarter
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.newPokemon
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.Table
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.deleteWhere
import org.jetbrains.exposed.v1.jdbc.insertIgnore
import org.jetbrains.exposed.v1.jdbc.selectAll
import org.jetbrains.exposed.v1.jdbc.transactions.transaction
import kotlin.random.Random

/** The starters of the five regions, in order: grass, fire and water of each one. */
val STARTERS = listOf(
    1, 4, 7,
    152, 155, 158,
    252, 255, 258,
    387, 390, 393,
    495, 498, 501,
)

const val STARTER_LEVEL = 5

private object StarterChoices : Table("starter_choices") {
    val userId = long("user_id")
    val pokemonId = integer("pokemon_id")
    override val primaryKey = PrimaryKey(userId)
}

/** The user has not chosen a starter any more. Inside a transaction only. */
fun forgetStarter(userId: Long) {
    StarterChoices.deleteWhere { StarterChoices.userId eq userId }
}

/** Each user chooses a starter once, whatever Pokémon they have. [random] decides how it is. */
class StarterRepository(private val database: Database, private val random: Random = Random.Default) {
    suspend fun hasChosen(userId: Long): Boolean = query {
        !StarterChoices.selectAll().where { StarterChoices.userId eq userId }.empty()
    }

    /**
     * Gives the user that one of [STARTERS], as the wild ones are but at [STARTER_LEVEL] and with nothing of
     * what a capture gives, or answers null when they had already chosen. The choice and the copy are saved
     * together, and of two choices at once only the first one counts.
     */
    suspend fun choose(userId: Long, pokemonId: Int): PokemonCopy? = query {
        // The second of two at once waits here for the first one
        val chosen = StarterChoices.insertIgnore {
            it[StarterChoices.userId] = userId
            it[StarterChoices.pokemonId] = pokemonId
        }
        if (chosen.insertedCount == 0) return@query null

        val starter = newPokemon(pokemonId, random.nextDouble() < SHINY_CHANCE, STARTER_LEVEL, random)
        copiesWithIds(userId, listOf(addStarter(userId, starter))).single()
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
