package dev.pokegame.battle

import dev.pokegame.pokedex.Move

/** Turns that what its holder brings lasts with the item for it, counted as the usual ones */
private const val LONG_TURNS = LONG_FIELD_TURNS

private const val GRIPPED_TURNS = 7
private const val TIGHT_TRAP_PART = 6
private const val POLICY_STAGES = 2

private const val LIGHT_CLAY = "light-clay"
private const val TERRAIN_EXTENDER = "terrain-extender"
private const val ROOM_SERVICE = "room-service"
private const val ADRENALINE_ORB = "adrenaline-orb"
private const val THROAT_SPRAY = "throat-spray"
private const val BLUNDER_POLICY = "blunder-policy"
private const val MIRROR_HERB = "mirror-herb"
private const val EJECT_PACK = "eject-pack"
private const val BINDING_BAND = "binding-band"
private const val GRIP_CLAW = "grip-claw"
private const val DESTINY_KNOT = "destiny-knot"
private const val FLOAT_STONE = "float-stone"
internal const val SHED_SHELL = "shed-shell"

/** What makes each weather last longer; nothing does it for the extreme ones */
private val ROCKS = mapOf(
    Weather.RAIN to "damp-rock",
    Weather.SUN to "heat-rock",
    Weather.SANDSTORM to "smooth-rock",
    Weather.SNOW to "icy-rock",
    Weather.HAIL to "icy-rock",
)

/** What [delta] ends up being for this one, by its ability */
internal fun Combatant.changed(delta: Int): Int = delta * (rules?.stages ?: 1)

/** Whether something that moves [stat] by [delta] would really do it */
internal fun Combatant.canChange(stat: Stat, delta: Int): Boolean =
    if (changed(delta) > 0) stage(stat) < BattleConfig.MAX_STAGE else stage(stat) > -BattleConfig.MAX_STAGE

/** Whether what raises [stat] would do something, which for a Contrary is to lower it */
internal fun Combatant.canRaise(stat: Stat) = canChange(stat, 1)

/** Whether raising [stat] would be good for it */
internal fun Combatant.gains(stat: Stat) = changed(1) > 0 && canRaise(stat)

private fun seed(terrain: Terrain, stat: Stat) = ItemRules(
    wants = { state.terrain?.id == terrain && active(it).canRaise(stat) },
    eaten = { boost(it, listOf(stat to 1), it) },
)

private fun charged(type: String, stat: Stat) = ItemRules(
    reaction = Reaction(
        Answer.EACH_HIT,
        wants = { side, blow -> blow.type == type && active(side).canRaise(stat) },
        eaten = { side, _ -> boost(side, listOf(stat to 1), side) },
    ),
)

/**
 * The items of weather and field, those that raise stats and those that force changes. The ones
 * with no hooks are read by their id where their rule applies.
 */
internal val TACTICAL_ITEMS: Map<String, ItemRules> = buildMap {
    put("electric-seed", seed(Terrain.ELECTRIC, Stat.DEFENSE))
    put("grassy-seed", seed(Terrain.GRASSY, Stat.DEFENSE))
    put("misty-seed", seed(Terrain.MISTY, Stat.SPECIAL_DEFENSE))
    put("psychic-seed", seed(Terrain.PSYCHIC, Stat.SPECIAL_DEFENSE))
    put("absorb-bulb", charged("water", Stat.SPECIAL_ATTACK))
    put("luminous-moss", charged("water", Stat.SPECIAL_DEFENSE))
    put("cell-battery", charged("electric", Stat.ATTACK))
    put("snowball", charged("ice", Stat.ATTACK))
    put(
        "eject-button",
        ItemRules(
            reaction = Reaction(
                Answer.AFTER_MOVE,
                wants = { side, blow -> !blow.foreseen && !blow.drags && state.team(side).bench.isNotEmpty() },
                eaten = { side, _ -> ejected = side },
            ),
        ),
    )
    put(
        "red-card",
        ItemRules(
            reaction = Reaction(
                Answer.AFTER_MOVE,
                wants = { _, blow ->
                    val attacker = blow.attacker
                    !blow.foreseen && !blow.drags && attacker != null && !active(attacker).fainted &&
                        state.team(attacker).bench.isNotEmpty()
                },
                eaten = { side, _ -> expelled = side.other },
            ),
        ),
    )
    (
        ROCKS.values.toSet() + listOf(
            LIGHT_CLAY, TERRAIN_EXTENDER, ROOM_SERVICE, ADRENALINE_ORB, THROAT_SPRAY, BLUNDER_POLICY, MIRROR_HERB,
            EJECT_PACK, SHED_SHELL, BINDING_BAND, GRIP_CLAW, DESTINY_KNOT, FLOAT_STONE,
        )
        ).forEach { put(it, ItemRules()) }
}

private fun Combatant.lasting(usual: Int, item: String?) = if (item != null && carries(item)) LONG_TURNS else usual

/** How long the [weather], the terrain and the [barrier] that [side] brings last, out of the [usual] turns */
internal fun BattleTurn.weatherTurns(side: SideId, weather: Weather, usual: Int): Int =
    active(side).lasting(usual, ROCKS[weather])

internal fun BattleTurn.terrainTurns(side: SideId, usual: Int): Int = active(side).lasting(usual, TERRAIN_EXTENDER)

internal fun BattleTurn.barrierTurns(side: SideId, barrier: Barrier): Int =
    active(side).lasting(barrier.turns, LIGHT_CLAY.takeIf { barrier.screen })

/** What the active Pokémon of [side] uses up to change its own [stat], unless it cannot */
private fun BattleTurn.spendFor(side: SideId, item: String, stat: Stat, delta: Int) {
    val holder = active(side)
    if (holder.fainted || !holder.carries(item) || !holder.canChange(stat, delta)) return
    activateItem(side, spent = true)
    boost(side, listOf(stat to delta), side)
}

/** Trick Room calls this for both sides as it starts, and for whoever comes out while it lasts */
internal fun BattleTurn.serveRoom(side: SideId) = spendFor(side, ROOM_SERVICE, Stat.SPEED, -1)

/** An Intimidate has reached [side], whose Attack [could] still move, even if something has kept it from falling */
internal fun BattleTurn.rouse(side: SideId, could: Boolean) {
    if (could) spendFor(side, ADRENALINE_ORB, Stat.SPEED, 1)
}

/** After a move of sound that has worked, unless the battle is over with it or Sheer Force gives it up */
internal fun BattleTurn.sprayThroat(side: SideId, move: Move) {
    if (!MoveFlags.has(move.id, "sound") || ended || state.team(side.other).beaten) return
    if (active(side).ability == "sheer-force" && MoveFlags.has(move.id, "secondary")) return
    spendFor(side, THROAT_SPRAY, Stat.SPECIAL_ATTACK, 1)
}

/** Its [move] has missed because of its accuracy */
internal fun BattleTurn.insure(side: SideId, move: Move) {
    if (!move.knocksOut) spendFor(side, BLUNDER_POLICY, Stat.SPEED, POLICY_STAGES)
}

/** How many ends of turn the trap set by [side] is counted for, the last of which frees who is in it */
internal fun BattleTurn.trapCount(side: SideId): Int =
    if (active(side).carries(GRIP_CLAW)) GRIPPED_TURNS + 1 else BattleConfig.MIN_TRAP_COUNT + random.nextInt(2)

internal val Combatant.tightens: Boolean get() = carries(BINDING_BAND)

/** The part of its maximum HP it loses each turn to what traps it */
internal val Combatant.trapPart: Int get() = if (tightlyTrapped) TIGHT_TRAP_PART else BattleConfig.TRAP_DAMAGE

/** [weight] as it is while it holds this, in hectograms */
internal fun Combatant.lightened(weight: Int): Int = if (carries(FLOAT_STONE)) maxOf(weight / 2, 1) else weight

/**
 * [side] falls in love with the one in front and, if it holds a Destiny Knot, so does the other.
 * What makes somebody fall in love, as Attract, checks before whether it can.
 */
internal fun BattleTurn.fallInLove(side: SideId) {
    val other = side.other
    update(side) { it.copy(infatuated = true) }
    message(MessageKey.INFATUATED, side)
    val loved = active(other)
    if (!active(side).carries(DESTINY_KNOT) || loved.fainted || loved.infatuated || loved.ability == "oblivious") return
    activateItem(side, spent = false)
    update(other) { it.copy(infatuated = true) }
    message(MessageKey.INFATUATED, other)
}

/** The stats of [side] have just [raised] and [lowered]; the items that wait for it act once the move is over */
internal fun BattleTurn.noteStages(side: SideId, raised: Map<Stat, Int>, lowered: Boolean) {
    if (lowered && active(side).carries(EJECT_PACK)) shaken += side
    val other = side.other
    if (raised.isEmpty() || !active(other).carries(MIRROR_HERB)) return
    val before = copying[other].orEmpty()
    copying[other] = before + raised.mapValues { (stat, by) -> by + (before[stat] ?: 0) }
}

/** Those with a Mirror Herb take the stats the other one has just raised, as far as they can */
internal fun BattleTurn.copyRaises() {
    val waiting = SideId.entries.filter { side ->
        !active(side).fainted && active(side).carries(MIRROR_HERB) && copying[side].orEmpty().keys.any(active(side)::canRaise)
    }
    // One of them copying does not set off the other
    for (side in if (waiting.size == 2) bySpeed() else waiting) {
        val raised = copying.getValue(side).filterKeys(active(side)::canRaise)
        activateItem(side, spent = true)
        boost(side, raised.toList(), side, mirrored = true)
    }
    copying.clear()
}

/** The one a Red Card has been shown to goes, before anybody is told to have fainted */
internal fun BattleTurn.expel() {
    val side = expelled ?: return
    expelled = null
    if (ended) return
    // It has had the time to eat, as with Dragon Tail
    eatBerries()
    // It is its own move that has set it off, so nothing goes through its ability
    dragOut(side, by = active(side))
}

/** Who has to leave because of what it held. Only one does it at once, the faster one of two */
internal fun BattleTurn.leaver(): SideId? {
    val pressed = ejected
    // It may have been taken from it meanwhile
    val scared = shaken.filter { !active(it).fainted && active(it).carries(EJECT_PACK) && state.team(it).bench.isNotEmpty() }
    ejected = null
    shaken.clear()
    if (pressed != null) return pressed.takeUnless { active(it).fainted }
    val side = (if (scared.size == 2) bySpeed() else scared).firstOrNull() ?: return null
    activateItem(side, spent = true)
    return side
}
