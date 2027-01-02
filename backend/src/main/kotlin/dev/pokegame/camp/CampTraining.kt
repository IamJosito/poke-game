package dev.pokegame.camp

import dev.pokegame.battle.BattleState
import dev.pokegame.battle.ExperienceMultipliers
import dev.pokegame.battle.SideId
import dev.pokegame.battle.experienceGained
import dev.pokegame.battle.experienceOf
import dev.pokegame.captures.copiesWithIds
import dev.pokegame.captures.evolutionAt
import dev.pokegame.captures.giveShed
import dev.pokegame.captures.saveBattleProgress
import dev.pokegame.friends.reservedCopiesOf
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.shinyshop.CAMP
import dev.pokegame.shinyshop.ShinyCatalog
import dev.pokegame.shinyshop.boughtFigure
import dev.pokegame.tokens.settleSpeciesTokens
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import java.time.Instant
import kotlin.random.Random

/**
 * What one of the Camp got in a battle, being [pokemonId] before it: [evolvedTo] when it evolved at the end, and
 * [shed] what it left behind then.
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CampGrowth(
    val copyId: Long,
    val pokemonId: Int,
    val shiny: Boolean,
    val nickname: String?,
    val gained: Int,
    val fromLevel: Int,
    val level: Int,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val evolvedTo: Int? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val shed: Int? = null,
)

/**
 * Gives those of the Camp of [userId] their part of what the battle that ends as [last] gave [side], by the same rules
 * as one of the team that has not fought: rival by rival and, unless the side [lost], evolving at the end. Those that
 * fought in it, in [fighting], are left out, as are the ones reserved for a friend. Answers those that got something,
 * in the order of the Camp. Inside a transaction that holds the user only.
 */
fun ShinyCatalog.trainCamp(
    userId: Long,
    last: BattleState,
    side: SideId,
    fighting: List<Long>,
    lost: Boolean,
    random: Random,
    now: Instant,
): List<CampGrowth> {
    val defeated = last.defeated[side].orEmpty()
    if (defeated.isEmpty()) return emptyList()
    val percent = boughtFigure(userId, CAMP, "experiencePercent") ?: return emptyList()
    val busy = reservedCopiesOf(userId) + fighting
    val ids = campOf(userId).map { it.copyId }.filter { it !in busy }
    if (ids.isEmpty()) return emptyList()
    val copies = copiesWithIds(userId, ids).associateBy { it.id }
    // The Lucky Egg counts for them too; the Exp. Share has nothing to do with the Camp
    val multipliers: ExperienceMultipliers =
        last.rules.experienceOf(side, fought = true).copy(share = percent / 100.0)
    val grown = ids.mapNotNull { copies[it] }.mapNotNull { copy ->
        var level = copy.level
        var experience = copy.experience
        var gained = 0
        for (beaten in defeated) {
            if (level >= MAX_LEVEL) break
            val amount = experienceGained(
                copy.pokemonId, level, experience, beaten, multipliers, last.rules.upgradesOf(side),
            )
            Pokedex.levelAfter(copy.pokemonId, level, experience, amount).let { (reached, left) ->
                level = reached
                experience = left
            }
            gained += amount
        }
        if (gained == 0) return@mapNotNull null
        val evolution = if (!lost && level > copy.level) {
            evolutionAt(copy.pokemonId, level, copy.ability, copy.heldItem, random)
        } else {
            null
        }
        val kept = saveBattleProgress(
            userId,
            copy.id,
            copy.pokemonId,
            evolution?.into ?: copy.pokemonId,
            level,
            experience,
            evolution?.ability,
        )
        if (!kept) return@mapNotNull null
        CampGrowth(
            copy.id,
            copy.pokemonId,
            copy.shiny,
            copy.nickname,
            gained,
            copy.level,
            level,
            evolution?.into,
            evolution?.let { giveShed(userId, copy.id, copy.pokemonId) },
        )
    }
    // A new species of the Pokédex may have earned tokens, as any other
    if (grown.any { it.evolvedTo != null }) settleSpeciesTokens(userId, now)
    return grown
}
