package dev.pokegame.captures

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** The stat points a copy has to give out */
const val MAX_STAT_POINTS = 66

/** The most points one stat can get */
const val MAX_POINTS_PER_STAT = 32

/** The computed stats and their sum. */
@Serializable
data class StatsResponse(
    val hp: Int,
    val attack: Int,
    val defense: Int,
    val specialAttack: Int,
    val specialDefense: Int,
    val speed: Int,
    val total: Int,
)

/** The stat points given to each stat. */
@Serializable
data class StatPointsResponse(
    val hp: Int,
    val attack: Int,
    val defense: Int,
    val specialAttack: Int,
    val specialDefense: Int,
    val speed: Int,
)

@Serializable
data class MoveSlotResponse(val id: String, val pp: Int)

/**
 * One copy and its place: a slot of a Box, where [box] starts at 1 and [slot] at 0, counting rows
 * from the top left, or else [teamSlot] in the team, from 0 to 5.
 * [experience] is the one gained inside its level. Only a visitor's copies have a [seal].
 */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class CopyResponse(
    val id: Long,
    val pokemonId: Int,
    val capturedAt: String,
    val box: Int?,
    val slot: Int?,
    val teamSlot: Int?,
    @SerialName("protected") val isProtected: Boolean,
    val shiny: Boolean,
    val working: Boolean,
    /** In a trade or a gift a friend has not answered */
    val reserved: Boolean,
    val level: Int,
    val experience: Int,
    val experienceToNext: Int,
    val nickname: String?,
    val nature: String,
    val ability: String,
    val gender: String?,
    val statPoints: StatPointsResponse,
    val freeStatPoints: Int,
    val stats: StatsResponse,
    val moves: List<MoveSlotResponse>,
    val originalTrainer: String?,
    val fromAdmin: Boolean,
    val currentTrainer: String?,
    /** The id of the item it holds, or null */
    val heldItem: String?,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val seal: String? = null,
)

private fun StatBlock.toPoints() = StatPointsResponse(hp, attack, defense, specialAttack, specialDefense, speed)

private fun StatBlock.toStats() = StatsResponse(hp, attack, defense, specialAttack, specialDefense, speed, total)

fun PokemonCopy.toResponse(seal: String? = null) = CopyResponse(
    id,
    pokemonId,
    capturedAt.toString(),
    boxNumber,
    boxSlot,
    teamSlot,
    isProtected,
    shiny,
    working,
    reserved,
    level,
    experience,
    Pokedex.experienceToNext(pokemonId, level, experience),
    nickname,
    nature,
    ability,
    gender,
    statPoints.toPoints(),
    MAX_STAT_POINTS - statPoints.total,
    Pokedex.stats(pokemonId, level, nature, statPoints).toStats(),
    moves.map { MoveSlotResponse(it, Pokedex.move(it).pp) },
    originalTrainer,
    fromAdmin,
    currentTrainer,
    heldItem,
    seal,
)
