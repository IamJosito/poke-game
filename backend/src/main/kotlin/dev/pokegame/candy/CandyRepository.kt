package dev.pokegame.candy

import dev.pokegame.battle.EVERSTONE
import dev.pokegame.battle.battlingCopiesOf
import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.copiesOfUser
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.evolutionAt
import dev.pokegame.captures.evolveCopy
import dev.pokegame.captures.giveShed
import dev.pokegame.captures.setCopyLevel
import dev.pokegame.friends.fightingCopiesOf
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import dev.pokegame.shop.setItem
import dev.pokegame.users.Users
import kotlin.random.Random
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.exposed.v1.core.eq
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.select
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** How many candies there are, the copies a battle holds and the evolutions still ahead of the others */
data class CandyState(val quantity: Int, val battling: Set<Long>, val evolutions: List<CandyEvolution>)

/**
 * Part of the way up, from [fromLevel] to [level]: as the species [from], which at that level turns [into] another
 * one, or into none in the last part. [shed] is the species left behind on evolving, if any.
 */
data class CandyStep(
    val fromLevel: Int,
    val level: Int,
    val from: Int,
    val into: Int?,
    val shed: Int?,
    val before: StatBlock,
    val after: StatBlock,
)

/** What the candies did to a copy, in [steps]: one for each evolution and one more for the levels after the last */
data class CandyUsed(val copyId: Long, val pokemonId: Int, val steps: List<CandyStep>, val left: Int)

/** Why candies could not be used. Nothing changes then. */
enum class CandyRefusal { WORKING, RESERVED, IN_BATTLE, MAX_LEVEL, TOO_MANY, NOT_ENOUGH }

sealed interface UseCandyResult {
    data class Used(val used: CandyUsed) : UseCandyResult
    data class Refused(val why: CandyRefusal) : UseCandyResult
    data object NotFound : UseCandyResult
}

/** The Rare Candies of each user. [random] picks among the evolutions of who has several. */
class CandyRepository(private val database: Database, private val random: Random = Random.Default) {
    suspend fun state(userId: Long): CandyState = query {
        val levels = mutableMapOf<Int, List<Pair<Int, Int>>>()
        val evolutions = copiesOfUser(userId)
            .filter { it.level < MAX_LEVEL && it.heldItem != EVERSTONE }
            .flatMap { copy ->
                evolutionsAhead(copy.pokemonId, copy.level, levels).map { (level, from, id) ->
                    CandyEvolution(copy.id, level, from, id)
                }
            }
        CandyState(candiesOf(userId), battlingCopiesOf(userId) + fightingCopiesOf(userId), evolutions)
    }

    /**
     * Spends [quantity] candies on that copy, with no experience left in the level it ends at. It goes up one level
     * at a time, evolving as after a battle at each one, so that many at once end as one by one. All or nothing, in
     * one transaction that holds the user, so of two requests at once the second one finds what the first one left.
     */
    suspend fun use(userId: Long, copyId: Long, quantity: Int): UseCandyResult = query {
        Users.select(Users.id).where { Users.id eq userId }.forUpdate().single()
        val copy = copiesWithIds(userId, listOf(copyId)).singleOrNull() ?: return@query UseCandyResult.NotFound
        val owned = candiesOf(userId)
        val why = refusal(copy, quantity, owned, battlingCopiesOf(userId) + fightingCopiesOf(userId))
        if (why != null) return@query UseCandyResult.Refused(why)

        val left = owned - quantity
        setItem(userId, RARE_CANDY, left)
        val (species, steps) = levelUp(userId, copy, copy.level + quantity)
        UseCandyResult.Used(CandyUsed(copyId, species, steps, left))
    }

    /** Takes [copy] up to [target], and answers the species it ends as and the way there */
    private fun levelUp(userId: Long, copy: PokemonCopy, target: Int): Pair<Int, List<CandyStep>> {
        var species = copy.pokemonId
        var ability = copy.ability
        var from = copy.level
        val steps = mutableListOf<CandyStep>()
        fun stats(id: Int, level: Int) = Pokedex.stats(id, level, copy.nature, copy.statPoints)
        for (level in copy.level + 1..target) {
            val evolution = evolutionAt(species, level, ability, copy.heldItem, random) ?: continue
            // What it leaves behind has the level it has when it evolves
            setCopyLevel(copy.id, level)
            evolveCopy(copy.id, evolution.into, evolution.ability)
            val shed = giveShed(userId, copy.id, species)
            steps += CandyStep(from, level, species, evolution.into, shed, stats(species, from), stats(evolution.into, level))
            species = evolution.into
            ability = evolution.ability
            from = level
        }
        setCopyLevel(copy.id, target)
        if (from < target) steps += CandyStep(from, target, species, null, null, stats(species, from), stats(species, target))
        return species to steps
    }

    private fun refusal(copy: PokemonCopy, quantity: Int, owned: Int, battling: Set<Long>): CandyRefusal? = when {
        copy.working -> CandyRefusal.WORKING
        copy.reserved -> CandyRefusal.RESERVED
        copy.id in battling -> CandyRefusal.IN_BATTLE
        copy.level >= MAX_LEVEL -> CandyRefusal.MAX_LEVEL
        quantity > MAX_LEVEL - copy.level -> CandyRefusal.TOO_MANY
        quantity > owned -> CandyRefusal.NOT_ENOUGH
        else -> null
    }

    private suspend fun <T> query(block: () -> T): T = withContext(Dispatchers.IO) {
        transaction(database) { block() }
    }
}
