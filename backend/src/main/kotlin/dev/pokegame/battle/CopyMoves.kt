package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val SLEEP_TALK = "sleep-talk"
private const val METRONOME = "metronome"
private const val COPYCAT = "copycat"
private const val MIMIC = "mimic"

/** Moves that make their user use another one */
internal val CALLING_MOVES = setOf(METRONOME, COPYCAT, SLEEP_TALK, ME_FIRST)

/** Moves that take or swap what the Pokémon in front has, or change the type of their user */
internal val COPY_MOVES = setOf(
    "conversion", "conversion-2", "guard-swap", MIMIC, "power-swap", "psych-up", "reflect-type", "role-play",
)

/** Moves of one species or of a boss, which hardly anybody else can get hold of */
internal val BOSS_MOVES = setOf(
    "blazing-torque", "combat-torque", "dynamax-cannon", "magical-torque", "noxious-torque", "wicked-torque",
)
private val HARD_TO_COPY = BOSS_MOVES + setOf("behemoth-bash", "behemoth-blade", "chatter", "tera-starstorm")

/** Those Metronome never brings out, among the ones of the Pokédex */
private val NOT_BY_METRONOME = setOf(
    "after-you", "belch", "bestow", COPYCAT, COUNTER, "covet", "destiny-bond", "detect", "endure", "feint", "focus-punch",
    "follow-me", "helping-hand", "life-dew", METRONOME, MIMIC, "mirror-coat", "protect", "quick-guard", "rage-fist",
    "rage-powder", "raging-bull", SLEEP_TALK, "snore", "snowscape", "switcheroo", "thief",
    BattleConfig.TRANSFORM, "trick", "wide-guard",
    // Those of a species, and most of the ones that came with the last games
    "apple-acid", "armor-cannon", "astral-barrage", "aura-wheel", "behemoth-bash", "behemoth-blade",
    "blazing-torque", "body-press", "bouncy-bubble", "branch-poke", "breaking-swipe", "buzzy-buzz", "chatter",
    "chilling-water", "collision-course", "combat-torque", "decorate", "diamond-storm", "double-iron-bash",
    "dragon-ascent", "dragon-energy", "drum-beating", "dynamax-cannon", "electro-drift", "eternabeam",
    "false-surrender", "fiery-wrath", "fleur-cannon", "floaty-fall", "freezing-glare", "glacial-lance",
    "grav-apple", "jet-punch", "light-of-ruin", "magical-torque", "make-it-rain", "meteor-assault", "mind-blown",
    "natures-madness", "noxious-torque", "origin-pulse", "overdrive", "photon-geyser", "pika-papow",
    "population-bomb", "pounce", "precipice-blades", "pyro-ball", "raging-fury", "relic-song", "ruination",
    "secret-sword", "sizzly-slide", "snap-trap", "snarl", "spicy-extract", "spirit-break", "splishy-splash",
    "springtide-storm", "steam-eruption", "steel-beam", "strange-steam", "surging-strikes", "techno-blast",
    "tera-starstorm", "thunder-cage", "thunderous-kick", "trailblaze", "twin-beam", "v-create", "veevee-volley",
    "wicked-blow", "wicked-torque", "zippy-zap",
    "baddy-bad", "beak-blast", "comeuppance", "double-shock", "freezy-frost", "glitzy-glow", "hyper-drill",
    "hyperspace-fury", "hyperspace-hole", ME_FIRST, "moongeist-beam", "order-up", "plasma-fists", "salt-cure",
    "sappy-seed", "shell-trap", "sparkly-swirl", "spectral-thief", "sunsteel-strike", "thousand-arrows",
    "thousand-waves",
    "baneful-bunker", CHILLY_RECEPTION, "crafty-shield", "freeze-shock", "ice-burn", "kings-shield", MAT_BLOCK, "obstruct",
    REVIVAL_BLESSING, SHED_TAIL, "silk-trap", SNATCH, "spiky-shield",
    "clangorous-soul", "doodle", "fillet-away", "jungle-healing", "power-shift", "tidy-up",
)

/** Those Copycat fails to repeat. Mirror Coat is one of them, as it has not been chosen to give back a hit */
private val NOT_BY_COPYCAT = HARD_TO_COPY + setOf(
    "belch", "bestow", COPYCAT, COUNTER, "covet", "destiny-bond", "detect", "dragon-tail", "endure", "feint", "focus-punch",
    "follow-me", "helping-hand", METRONOME, MIMIC, "mirror-coat", "protect", "rage-powder", "roar", SLEEP_TALK,
    BattleConfig.STRUGGLE, "switcheroo", "thief", BattleConfig.TRANSFORM, "trick", "whirlwind",
    "beak-blast", ME_FIRST, "shell-trap",
    "baneful-bunker", "burning-bulwark", "circle-throw", "kings-shield", MAT_BLOCK, SNATCH, "spiky-shield",
)

/** Those nobody uses in its sleep, with the ones that take a turn before hitting but for the newest two */
private val NOT_BY_SLEEP_TALK = BattleConfig.CHARGING.keys - setOf("electro-shot", "meteor-beam") + BOSS_MOVES +
    setOf("belch", "chatter", COPYCAT, "focus-punch", METRONOME, MIMIC, SLEEP_TALK, BattleConfig.UPROAR) +
    setOf("beak-blast", BIDE, ME_FIRST, "shell-trap")

private val NOT_BY_MIMIC =
    CALLING_MOVES + HARD_TO_COPY + setOf("belch", MIMIC, BattleConfig.STRUGGLE, BattleConfig.TRANSFORM)

/** Abilities neither Role Play, Doodle nor Entrainment can copy */
internal val UNCOPYABLE = setOf("trace", "imposter", "neutralizing-gas", NO_ABILITY)

internal val DEFENSES = setOf(Stat.DEFENSE, Stat.SPECIAL_DEFENSE)
internal val ATTACKS = setOf(Stat.ATTACK, Stat.SPECIAL_ATTACK)

/** What Metronome may bring out: any move the battles can play but for the official exceptions */
internal val METRONOME_MOVES: List<String> by lazy {
    (Pokedex.moveIds - Pokedex.disabledMoves - NOT_BY_METRONOME).sorted()
}

/** The move [caller] makes [side] use, [before] being the last one used until now; null when it fails */
internal fun BattleTurn.calledBy(side: SideId, caller: Move, before: String?): String? {
    val user = active(side)
    return when (caller.id) {
        METRONOME -> METRONOME_MOVES[random.nextInt(METRONOME_MOVES.size)]
        COPYCAT -> repeatable(before)
        ME_FIRST -> outrun(side)
        // It does not matter whether they have PP left
        else -> user.moves.map { it.id }.filter { it !in NOT_BY_SLEEP_TALK }
            .takeIf { user.status == Status.SLEEP && it.isNotEmpty() }?.let { it[random.nextInt(it.size)] }
    }
}

private fun repeatable(move: String?): String? =
    move?.takeIf { it !in NOT_BY_COPYCAT && it !in Pokedex.disabledMoves }

/** False when it does nothing */
internal fun BattleTurn.copyFrom(side: SideId, move: Move): Boolean {
    val worked = when (move.id) {
        "conversion" -> changeType(side, active(side).firstType)
        "conversion-2" -> resist(side)
        "guard-swap" -> swapStages(side, DEFENSES, MessageKey.GUARD_SWAPPED)
        "power-swap" -> swapStages(side, ATTACKS, MessageKey.POWER_SWAPPED)
        MIMIC -> mimic(side)
        "psych-up" -> copyStages(side)
        "reflect-type" -> reflectType(side)
        else -> playRole(side) ?: return false
    }
    if (!worked) message(MessageKey.FAILED, side)
    return worked
}

/** The type of its first move for Conversion, which sees Hidden Power as any other of Normal */
private val Combatant.firstType: String
    get() = moves.first().id.let { if (it == "hidden-power") "normal" else Pokedex.move(it).type }

/** It fails for a type it already has */
internal fun BattleTurn.changeType(side: SideId, type: String): Boolean {
    if (type in active(side).types) return false
    update(side) { it.retyped(listOf(type)) }
    emit(Message(MessageKey.TYPE_CHANGED, side, pokemonType = type))
    return true
}

/** The types, other than those of [user], that resist or ignore the last move [foe] has used */
private fun resisting(user: Combatant, foe: Combatant): List<String> {
    val last = foe.lastUsed ?: return emptyList()
    val type = if (last == BattleConfig.STRUGGLE) "normal" else Pokedex.move(last).type
    return TYPES.filter { it !in user.types && effectiveness(type, listOf(it)) < 1 }
}

private fun BattleTurn.resist(side: SideId): Boolean {
    val types = resisting(active(side), active(side.other))
    return types.isNotEmpty() && changeType(side, types[random.nextInt(types.size)])
}

private fun BattleTurn.reflectType(side: SideId): Boolean {
    val added = active(side.other).addedType
    val types = active(side.other).copy(addedType = null).types.filter { it != NO_TYPE }
    if (types.isEmpty() && added == null) return false
    update(side) { it.copy(typeOverride = types.ifEmpty { listOf("normal") }, addedType = added) }
    message(MessageKey.TYPE_COPIED, side)
    return true
}

internal fun BattleTurn.setStages(side: SideId, stages: Map<Stat, Int>) {
    val moved = stages.filterValues { it != 0 }
    update(side) { it.copy(stages = moved) }
    emit(StagesSet(side, moved))
}

internal fun BattleTurn.swapStages(side: SideId, stats: Set<Stat>, told: MessageKey): Boolean {
    val own = active(side).stages
    val other = active(side.other).stages
    setStages(side, own - stats + other.filterKeys { it in stats })
    setStages(side.other, other - stats + own.filterKeys { it in stats })
    message(told, side)
    return true
}

/** With what makes the critical hits of the other one more likely, or none of it */
private fun BattleTurn.copyStages(side: SideId): Boolean {
    val foe = active(side.other)
    setStages(side, foe.stages)
    update(side) { it.copy(focused = foe.focused, laserTurns = foe.laserTurns) }
    message(MessageKey.STATS_COPIED, side)
    return true
}

internal fun canPlay(self: Combatant, foe: Combatant): Boolean =
    foe.baseAbility !in UNCOPYABLE && foe.baseAbility != self.baseAbility

/** The ability it copies goes off as if it had just come out; null when its own Ability Shield stops it */
private fun BattleTurn.playRole(side: SideId): Boolean? {
    val ability = active(side.other).baseAbility
    if (!canPlay(active(side), active(side.other))) return false
    if (shieldsAbility(side)) return null
    loseAbility(side, Message(MessageKey.ABILITY_COPIED, side, ability = ability)) { it.copy(abilityOverride = ability) }
    cureImmune(side)
    runEntry(side)
    return true
}

/** What Mimic would learn from [foe], if anything */
private fun learnt(self: Combatant, foe: Combatant): String? = foe.lastMove?.takeIf { last ->
    self.transformed == null && self.moves.any { it.id == MIMIC } && last !in NOT_BY_MIMIC &&
        self.moves.none { it.id == last }
}

/** The move takes the place of Mimic, with all its PP, until its user leaves */
private fun BattleTurn.mimic(side: SideId): Boolean {
    val user = active(side)
    val id = learnt(user, active(side.other)) ?: return false
    val slot = user.moves.indexOfFirst { it.id == MIMIC }
    val pp = Pokedex.move(id).pp
    update(side) {
        it.copy(
            mimicked = Mimicked(slot, user.moves[slot]),
            moves = user.moves.mapIndexed { index, move -> if (index == slot) BattleMove(id, pp, pp) else move },
        )
    }
    emit(Message(MessageKey.MIMICKED, side, move = id))
    return true
}

internal fun Combatant.sum(stats: Set<Stat>) = stats.sumOf(::stage)

/** How badly who has [types] takes the types of [foe] */
internal fun weakness(foe: Combatant, types: List<String>) = foe.types.maxOf { effectiveness(it, types) }

/** Whether there is no use at all in the rival using [move] now, as there is nothing worth copying */
internal fun pointlessToCopy(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    return when (move.id) {
        COPYCAT -> repeatable(state.lastMove) == null
        "conversion" -> self.firstType in self.types
        "conversion-2" -> resisting(self, foe).isEmpty()
        "guard-swap" -> foe.sum(DEFENSES) <= self.sum(DEFENSES)
        "power-swap" -> foe.sum(ATTACKS) <= self.sum(ATTACKS)
        "psych-up" -> foe.stages.values.sum() <= self.stages.values.sum()
        "reflect-type" -> foe.types.toSet() == self.types.toSet() || foe.types.all { it == NO_TYPE }
        "role-play" -> self.shieldedAbility || !canPlay(self, foe) || foe.baseAbility in WITHOUT_EFFECT
        MIMIC -> learnt(self, foe) == null
        else -> false
    }
}

/** Whether a rival that thinks finds [move], which is not [pointlessToCopy], worth a turn */
internal fun worthwhileToCopy(state: BattleState, move: Move): Boolean {
    val self = state.rival.current
    val foe = state.player.current
    fun attacks(id: String?) = id != null && id != BattleConfig.STRUGGLE &&
        Pokedex.move(id).let { it.damageClass != "status" && multiplierOf(it, self, foe) > 1 }
    return when (move.id) {
        // Anything is better than what does nothing
        METRONOME -> self.moves.map { Pokedex.move(it.id) }
            .none { it.damageClass != "status" && multiplierOf(it, self, foe) > 0 }
        COPYCAT -> attacks(state.lastMove)
        // It is used before the foe does it again
        MIMIC, ME_FIRST -> attacks(foe.lastMove)
        "conversion", "role-play" -> true
        "conversion-2" -> weakness(foe, self.types) > 1
        "guard-swap" -> foe.sum(DEFENSES) - self.sum(DEFENSES) >= 2
        "power-swap" -> foe.sum(ATTACKS) - self.sum(ATTACKS) >= 2
        "psych-up" -> foe.stages.values.sum() - self.stages.values.sum() >= 2
        "reflect-type" -> weakness(foe, foe.types) < weakness(foe, self.types)
        else -> false
    }
}
