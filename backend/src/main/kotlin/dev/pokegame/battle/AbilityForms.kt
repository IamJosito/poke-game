package dev.pokegame.battle

import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

internal const val MULTITYPE = "multitype"
internal const val ZEN_MODE = "zen-mode"
private const val PLATE = "-plate"

/**
 * Another form a species takes in a battle: its types, its base stats if they are not the same, and its
 * [sprite], as it is named among those of PokeAPI
 */
@Serializable
data class Form(val id: String, val types: List<String>, val sprite: String, val baseStats: StatBlock? = null)

/**
 * The forms of each species, by its number in the National Pokédex, also of those that are not in this
 * one yet: `battle-forms.json`. The ability of who takes them, in its [Shape], tells which one and when
 */
internal object BattleForms {
    val all: Map<Int, List<Form>> =
        checkNotNull(BattleForms::class.java.getResourceAsStream("/pokedex/battle-forms.json")) {
            "battle-forms.json is missing"
        }.use { Json.decodeFromString(it.readBytes().decodeToString()) }

    /** By their id */
    fun of(species: Int): Map<String, Form> = all[species].orEmpty().associateBy { it.id }
}

/** How an ability changes the form of who has it, if its species has any */
internal class Shape(
    /** Looked at only once each turn is over, and not as soon as something changes */
    val atTurnEnd: Boolean = false,
    /** It has a banner */
    val announced: Boolean = true,
    /** The id of the form it has to be in, by the weather that reaches it; null for its own */
    val form: (Combatant, Weather?) -> String?,
)

/** The type of the plate it holds, whether anything it holds works or not */
private val Combatant.plated: String? get() = heldItem?.let(::typeOfPlate)

/** The form of each ability: Forecast, Flower Gift, Zen Mode and Multitype */
internal val SHAPES: Map<String, Shape> = mapOf(
    "forecast" to Shape { _, weather ->
        when {
            weather == null -> null
            weather.sunny -> "sunny"
            weather.rainy -> "rainy"
            weather.frosty -> "snowy"
            else -> null
        }
    },
    FLOWER_GIFT to Shape { _, weather -> "sunshine".takeIf { weather?.sunny == true } },
    ZEN_MODE to Shape(atTurnEnd = true, announced = false) { holder, _ -> "zen".takeIf { holder.halfway() } },
    MULTITYPE to Shape(announced = false) { holder, _ -> holder.plated },
)

/** In [form], or in its own one, which leaves behind the types and the stats the moves had given it */
internal fun Combatant.taking(form: Form?): Combatant {
    val usual = formless ?: naturalStats ?: stats
    val other = form?.baseStats?.let {
        Pokedex.stats(it, pokemon.level, pokemon.nature, pokemon.points).copy(hp = stats.hp)
    }
    return copy(
        form = form,
        stats = other ?: usual,
        formless = usual.takeIf { other != null },
        naturalStats = null,
        typeOverride = null,
        addedType = null,
    )
}

/** As it is out of the battle too: only a Multitype is in a form because of what it holds */
internal fun Combatant.inItsForm(): Combatant =
    if (pokemon.ability == MULTITYPE && forms.isNotEmpty()) taking(plated?.let(forms::get)) else this

/**
 * The active Pokémon of [side] takes the form its ability asks for as things are, if it is not in it. Who
 * has lost that ability stays as it was, and who has turned into another one has the form it has copied
 */
internal fun BattleTurn.settleForm(side: SideId, atTurnEnd: Boolean = false) {
    val holder = active(side)
    val shape = holder.rules?.shape ?: return
    if (shape.atTurnEnd != atTurnEnd || holder.fainted || holder.transformed != null || holder.forms.isEmpty()) return
    val form = shape.form(holder, conditions.over(holder))?.let(holder.forms::get)
    if (form == holder.form) return
    if (shape.announced) announce(side) else learn(side)
    update(side) { it.taking(form) }
    emit(
        BattleEvent.FormChanged(
            side,
            form?.id,
            form?.sprite,
            active(side).types,
            ability = holder.ability.takeUnless { shape.announced },
        ),
    )
}

/** What changes with the weather or with what they hold, as soon as it does */
internal fun BattleTurn.settleForms() = SideId.entries.forEach { settleForm(it) }

/** A Multitype never lets its plate go, nor takes the one of anybody else: it is part of it */
internal fun Combatant.melds(item: String?): Boolean =
    baseAbility == MULTITYPE && transformed == null && item?.endsWith(PLATE) == true

/** Whether what [side] or the other one holds cannot change hands, or be lost, because it is part of one of them */
internal fun BattleTurn.melded(side: SideId): Boolean {
    val (one, other) = active(side) to active(side.other)
    return one.melds(one.heldItem) || other.melds(one.heldItem)
}

/** Whether it is one of those that a Flower Gift opens in the sun, and it is out: who has only copied it gets nothing */
internal fun Combatant.blossoms(weather: Weather?): Boolean =
    transformed == null && "sunshine" in forms && weather?.sunny == true

/** Whether nothing can change its types */
internal val Combatant.setInItsTypes: Boolean get() = baseAbility == MULTITYPE && transformed == null
