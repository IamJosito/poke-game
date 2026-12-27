package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

/** It doubles whatever its stats go up or down */
internal const val SIMPLE = "simple"
private const val CAMOUFLAGE = "camouflage"
private const val DOODLE = "doodle"
private const val ENTRAINMENT = "entrainment"
private const val MAGIC_POWDER = "magic-powder"
private const val SIMPLE_BEAM = "simple-beam"
private const val SKILL_SWAP = "skill-swap"

/** The type each one gives its target besides its own */
private val ADDING = mapOf("forests-curse" to "grass", "trick-or-treat" to "ghost")

/** Moves that change the type or the ability of one of the two */
internal val NATURE_MOVES =
    ADDING.keys + setOf(CAMOUFLAGE, DOODLE, ENTRAINMENT, MAGIC_POWDER, SIMPLE_BEAM, SKILL_SWAP)

/** Abilities that never change hands */
private val UNSWAPPABLE = PERMANENT + setOf("neutralizing-gas", ILLUSION, WONDER_GUARD, NO_ABILITY)

/** Entrainment and Simple Beam leave a Truant as it is, as Worry Seed does */
private fun Combatant.changeable(): Boolean = baseAbility !in PERMANENT && baseAbility != TRUANT

/** The type of the place, which without a terrain is Normal */
private fun typeOfPlace(terrain: Terrain?): String = when (terrain) {
    Terrain.ELECTRIC -> "electric"
    Terrain.GRASSY -> "grass"
    Terrain.MISTY -> "fairy"
    Terrain.PSYCHIC -> "psychic"
    null -> "normal"
}

/** False when it does nothing; what stops it is told here and a plain failure is not */
internal fun BattleTurn.useNatureMove(side: SideId, move: Move): Boolean {
    val target = side.other
    val worked = when (move.id) {
        CAMOUFLAGE -> becomes(side, typeOfPlace(conditions.terrain))
        MAGIC_POWDER -> becomes(target, "psychic")
        DOODLE -> {
            if (!canPlay(active(side), active(target))) false else giveAbility(side, active(target).baseAbility) ?: return false
        }
        ENTRAINMENT -> {
            if (!active(target).changeable() || !canPlay(active(target), active(side))) false else giveAbility(target, active(side).baseAbility) ?: return false
        }
        SIMPLE_BEAM -> active(target).baseAbility != SIMPLE && active(target).changeable() && giveAbility(target, SIMPLE) ?: return false
        SKILL_SWAP -> swapAbilities(side) ?: return false
        else -> addType(target, ADDING.getValue(move.id))
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

private fun BattleTurn.becomes(side: SideId, type: String): Boolean {
    if (active(side).types == listOf(type) || active(side).setInItsTypes) return false
    update(side) { it.retyped(listOf(type)) }
    emit(Message(MessageKey.TYPE_CHANGED, side, pokemonType = type))
    return true
}

/** It takes the place of the one another move had added */
private fun BattleTurn.addType(side: SideId, type: String): Boolean {
    if (type in active(side).types) return false
    update(side) { it.copy(addedType = type) }
    emit(Message(MessageKey.TYPE_ADDED, side, pokemonType = type))
    return true
}

/** It is told which one it is, and so whose it was is known too */
private fun BattleTurn.wear(side: SideId, ability: String) {
    if (active(side.other).baseAbility == ability) learn(side.other, ability)
    loseAbility(side, Message(MessageKey.ABILITY_CHANGED, side, ability = ability)) { it.copy(abilityOverride = ability) }
    learn(side, ability)
}

/** An ability it has just been given cures what it does not allow, and goes off as if it had just come out */
private fun BattleTurn.tryOn(side: SideId) {
    cureImmune(side)
    when (active(side).ability) {
        "own-tempo" -> clearHead(side)
        "oblivious" -> update(side) { it.copy(infatuated = false, tauntTurns = 0) }
        // It only turns into another one as it comes out
        "imposter" -> return
    }
    runEntry(side)
}

/** Null when its Ability Shield keeps it as it is */
private fun BattleTurn.giveAbility(side: SideId, ability: String): Boolean? {
    if (shieldsAbility(side)) return null
    wear(side, ability)
    tryOn(side)
    return true
}

private fun swappable(one: Combatant, other: Combatant): Boolean =
    one.baseAbility !in UNSWAPPABLE && other.baseAbility !in UNSWAPPABLE

/** Null when the Ability Shield of either of them does not allow it */
private fun BattleTurn.swapAbilities(side: SideId): Boolean? {
    val target = side.other
    val own = active(side).baseAbility
    val other = active(target).baseAbility
    if (!swappable(active(side), active(target))) return false
    if (shieldsAbility(target) || shieldsAbility(side)) return null
    message(MessageKey.ABILITIES_SWAPPED, side)
    learn(side, own)
    wear(side, other)
    wear(target, own)
    tryOn(target)
    tryOn(side)
    return true
}

/** Whether it does something for who has it */
private fun useful(ability: String): Boolean =
    ability in ABILITIES && ability !in WITHOUT_EFFECT && ability !in IDLE && ability !in HINDERING

/** They do nothing without the move, or the partner, that needs them */
private val IDLE = setOf("plus", "minus")

/** How much the best attack of [self] is multiplied by against a [foe] with [types] */
private fun reach(self: Combatant, types: List<String>): Double = self.moves.map { Pokedex.move(it.id) }
    .filter { it.damageClass != "status" }.maxOfOrNull { effectiveness(it.type, types) } ?: 0.0

/** The types [move] would leave the foe with */
private fun typesAfter(move: Move, foe: Combatant): List<String> =
    ADDING[move.id]?.let { foe.copy(addedType = it).types } ?: listOf("psychic")

/** Whether there is no use at all in the rival using [move], one of this file, now */
internal fun pointlessOnNature(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return when (move.id) {
        CAMOUFLAGE -> self.types == listOf(typeOfPlace(state.terrain?.id)) || self.setInItsTypes
        MAGIC_POWDER -> foe.types == listOf("psychic") || foe.setInItsTypes
        in ADDING -> ADDING.getValue(move.id) in foe.types
        DOODLE -> self.shieldedAbility || !canPlay(self, foe) || !useful(foe.baseAbility)
        ENTRAINMENT -> foe.shieldedAbility || !canPlay(foe, self) || !useful(foe.ability)
        SIMPLE_BEAM -> foe.shieldedAbility || foe.baseAbility == SIMPLE || !useful(foe.ability)
        SKILL_SWAP -> foe.shieldedAbility || self.shieldedAbility || !swappable(self, foe) || foe.baseAbility == self.baseAbility
        else -> false
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessOnNature], worth a turn */
internal fun worthwhileOnNature(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return when (move.id) {
        CAMOUFLAGE -> weakness(foe, listOf(typeOfPlace(state.terrain?.id))) < weakness(foe, self.types)
        DOODLE -> !useful(self.baseAbility)
        // Only to get rid of one that is of no use
        ENTRAINMENT, SKILL_SWAP -> !useful(self.baseAbility) && useful(foe.ability)
        SIMPLE_BEAM -> true
        else -> reach(self, typesAfter(move, foe)) > reach(self, foe.types)
    }
}
