package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StagesSet
import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex

internal const val SLEEP_TALK = "sleep-talk"
private const val METRONOME = "metronome"
private const val COPYCAT = "copycat"
private const val MIMIC = "mimic"
internal const val ASSIST = "assist"
internal const val INSTRUCT = "instruct"
internal const val MIRROR_MOVE = "mirror-move"
internal const val NATURE_POWER = "nature-power"

/** Moves that make their user use another one */
internal val CALLING_MOVES = setOf(METRONOME, COPYCAT, SLEEP_TALK, ME_FIRST, ASSIST, MIRROR_MOVE, NATURE_POWER)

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
    ASSIST, CELEBRATE, INSTRUCT, MIRROR_MOVE, NATURE_POWER,
)

/** Those Copycat fails to repeat. Mirror Coat is one of them, as it has not been chosen to give back a hit */
private val NOT_BY_COPYCAT = HARD_TO_COPY + setOf(
    "belch", "bestow", COPYCAT, COUNTER, "covet", "destiny-bond", "detect", "dragon-tail", "endure", "feint", "focus-punch",
    "follow-me", "helping-hand", METRONOME, MIMIC, "mirror-coat", "protect", "rage-powder", "roar", SLEEP_TALK,
    BattleConfig.STRUGGLE, "switcheroo", "thief", BattleConfig.TRANSFORM, "trick", "whirlwind",
    "beak-blast", ME_FIRST, "shell-trap",
    "baneful-bunker", "burning-bulwark", "circle-throw", "kings-shield", MAT_BLOCK, SNATCH, "spiky-shield",
    ASSIST, CELEBRATE, MIRROR_MOVE, NATURE_POWER,
)

/** Those nobody uses in its sleep, with the ones that take a turn before hitting but for the newest two */
private val NOT_BY_SLEEP_TALK = BattleConfig.CHARGING.keys - setOf("electro-shot", "meteor-beam") + BOSS_MOVES +
    setOf("belch", "chatter", COPYCAT, "focus-punch", METRONOME, MIMIC, SLEEP_TALK, BattleConfig.UPROAR) +
    setOf("beak-blast", BIDE, ME_FIRST, "shell-trap", ASSIST, CELEBRATE, MIRROR_MOVE, NATURE_POWER)

private val NOT_BY_MIMIC =
    CALLING_MOVES + HARD_TO_COPY + setOf("belch", MIMIC, CELEBRATE, BattleConfig.STRUGGLE, BattleConfig.TRANSFORM)

/** Those of the rest of the team Assist never brings out */
private val NOT_BY_ASSIST = BOSS_MOVES - "dynamax-cannon" + setOf(
    ASSIST, "baneful-bunker", "beak-blast", "belch", "bestow", "bounce", "burning-bulwark", CELEBRATE, "chatter", "circle-throw",
    COPYCAT, COUNTER, "covet", "destiny-bond", "detect", "dig", "dive", "dragon-tail", "endure", "feint", "fly",
    "focus-punch", "follow-me", "helping-hand", "hold-hands", "kings-shield", MAT_BLOCK, ME_FIRST, METRONOME, MIMIC,
    "mirror-coat", MIRROR_MOVE, NATURE_POWER, "phantom-force", "protect", "rage-powder", "roar", "shadow-force",
    "shell-trap", "sketch", SKY_DROP, SLEEP_TALK, SNATCH, "spiky-shield", "spotlight", "switcheroo", "tera-starstorm",
    "thief", BattleConfig.TRANSFORM, "trick", "whirlwind",
)

/** Those Mirror Move cannot give back, besides the status ones that are not for who is in front */
private val NOT_BY_MIRROR_MOVE = BOSS_MOVES + setOf(
    "beak-blast", "belch", BIDE, COUNTER, DOOM_DESIRE, FINAL_GAMBIT, "focus-punch", BattleConfig.FUTURE_SIGHT, "mirror-coat",
    "order-up", "shell-trap", "spit-up", BattleConfig.STRUGGLE,
)

/** The only status moves it does give back */
private val MIRRORED_STATUS = setOf(
    "attract", "baby-doll-eyes", "bestow", "block", "captivate", "charm", "confide", "confuse-ray", "corrosive-gas",
    "cotton-spore", "court-change", "dark-void", "defog", "disable", "eerie-impulse", "electrify", "embargo",
    "encore", "entrainment", "fairy-lock", "fake-tears", "feather-dance", "flash", "flatter", "foresight",
    "forests-curse", "gastro-acid", "glare", "grass-whistle", "growl", "guard-swap", "heal-block", "heart-swap",
    "hypnosis", "kinesis", "leech-seed", "leer", "lock-on", "lovely-kiss", "magic-powder", "magic-room", "mean-look",
    "memento", "metal-sound", "mind-reader", "miracle-eye", "nightmare", "noble-roar", "octolock", "odor-sleuth",
    "pain-split", "parting-shot", "play-nice", "poison-gas", "poison-powder", "powder", "power-swap", "psycho-shift",
    "quash", "roar", "sand-attack", "scary-face", "screech", "simple-beam", "sing", "skill-swap", "sleep-powder",
    "smokescreen", "soak", "speed-swap", "spicy-extract", "spider-web", "spite", "spore", "strength-sap",
    "string-shot", "stun-spore", "supersonic", "swagger", "sweet-kiss", "sweet-scent", "switcheroo", "tail-whip",
    "tar-shot", "taunt", "tearful-look", "teeter-dance", "telekinesis", "thunder-wave", "tickle", "topsy-turvy",
    "torment", "toxic", "toxic-thread", "trick", "trick-or-treat", "trick-room", "venom-drench", "whirlwind",
    "will-o-wisp", "wonder-room", "worry-seed", "yawn",
)

/** Those Instruct cannot have repeated, with the ones that need a turn to get ready or to rest */
private val NOT_BY_INSTRUCT = BOSS_MOVES + CALLING_MOVES + BattleConfig.CHARGING.keys + BattleConfig.RECHARGING +
    BattleConfig.ROLLING + (BattleConfig.RAMPAGES - "raging-fury") + setOf(
        "beak-blast", "belch", BIDE, CELEBRATE, "chatter", "focus-punch", "hold-hands", INSTRUCT, "kings-shield", MIMIC,
        "obstruct", "shell-trap", "sketch", BattleConfig.STRUGGLE, BattleConfig.TRANSFORM, BattleConfig.UPROAR,
    )

/** Abilities neither Role Play, Doodle nor Entrainment can copy */
internal val UNCOPYABLE = PERMANENT + setOf(
    "trace", "imposter", "neutralizing-gas", "forecast", FLOWER_GIFT, ILLUSION, WONDER_GUARD, NO_ABILITY,
)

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
        ASSIST -> state.team(side).lent().run { if (isEmpty()) null else this[random.nextInt(size)] }
        MIRROR_MOVE -> active(side.other).mirrorable
        NATURE_POWER -> naturalMove(conditions.terrain)
        // It does not matter whether they have PP left
        else -> user.moves.map { it.id }.filter { it !in NOT_BY_SLEEP_TALK }
            .takeIf { user.status == Status.SLEEP && it.isNotEmpty() }?.let { it[random.nextInt(it.size)] }
    }
}

/** What the rest of the team knows that Assist may bring out, whether they have fainted or have PP left or not */
private fun Team.lent(): List<String> =
    members.filterIndexed { index, _ -> index != active }.flatMap { it.moves }.map { it.id }.filter { it !in NOT_BY_ASSIST }

/** Its last move, when it can be given back with Mirror Move */
private val Combatant.mirrorable: String?
    get() = lastMove?.takeIf {
        it !in NOT_BY_MIRROR_MOVE && (it in MIRRORED_STATUS || Pokedex.move(it).damageClass != "status")
    }

/** What Nature Power turns into; with no terrain, what it would be in a building */
internal fun naturalMove(terrain: Terrain?): String = when (terrain) {
    null -> "tri-attack"
    Terrain.ELECTRIC -> "thunderbolt"
    Terrain.GRASSY -> "energy-ball"
    Terrain.MISTY -> "moonblast"
    Terrain.PSYCHIC -> "psychic"
}

/** The last move of this one, when Instruct could have it used again */
private val Combatant.repeatable: String?
    get() = lastMove?.takeIf { last ->
        last !in NOT_BY_INSTRUCT && moves.any { it.id == last && it.pp > 0 } && Volatile.HEATED !in volatiles &&
            Volatile.TRAP_SET !in volatiles && Volatile.TRAP_SPRUNG !in volatiles && lock?.kind != LockKind.RECHARGE
    }

/** The one in front uses its last move again as soon as this one is over. False when it cannot */
internal fun BattleTurn.instruct(side: SideId): Boolean {
    val target = side.other
    // It is still concentrating
    if (target !in done && actions[target] == Action.UseMove("focus-punch")) return false
    val move = active(target).repeatable ?: return false
    instructed = target to move
    emit(Message(MessageKey.INSTRUCTED, target, move = move))
    return true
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
    if (type in active(side).types || active(side).setInItsTypes) return false
    update(side) { it.retyped(listOf(type)) }
    emit(Message(MessageKey.TYPE_CHANGED, side, pokemonType = type))
    return true
}

/** The types, other than those of [user], that resist or ignore the last move [foe] has used */
private fun resisting(user: Combatant, foe: Combatant): List<String> {
    val last = foe.lastUsed ?: return emptyList()
    // Not known in the battles saved before it was kept
    val type = foe.lastUsedType ?: if (last == BattleConfig.STRUGGLE) "normal" else Pokedex.move(last).type
    return TYPES.filter { it !in user.types && effectiveness(type, listOf(it)) < 1 }
}

private fun BattleTurn.resist(side: SideId): Boolean {
    val types = resisting(active(side), active(side.other))
    return types.isNotEmpty() && changeType(side, types[random.nextInt(types.size)])
}

private fun BattleTurn.reflectType(side: SideId): Boolean {
    val added = active(side.other).addedType
    val types = active(side.other).copy(addedType = null).types.filter { it != NO_TYPE }
    if ((types.isEmpty() && added == null) || active(side).setInItsTypes) return false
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

/** Whether [self] may have the ability of [foe] */
internal fun canPlay(self: Combatant, foe: Combatant): Boolean = self.baseAbility !in PERMANENT &&
    foe.baseAbility !in UNCOPYABLE && foe.baseAbility != self.baseAbility

/** The ability it copies goes off as if it had just come out; null when its own Ability Shield stops it */
private fun BattleTurn.playRole(side: SideId): Boolean? {
    val ability = active(side.other).baseAbility
    if (!canPlay(active(side), active(side.other))) return false
    if (shieldsAbility(side)) return null
    loseAbility(side, Message(MessageKey.ABILITY_COPIED, side, ability = ability)) { it.copy(abilityOverride = ability) }
    SideId.entries.forEach { learn(it, ability) }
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
        ASSIST -> state.rival.lent().isEmpty()
        MIRROR_MOVE -> foe.mirrorable == null
        // Anything but what makes the foe hurt itself would only help it
        INSTRUCT -> foe.repeatable !in BattleConfig.COSTLY || foe.hp * 2 > foe.stats.hp
        "conversion" -> self.firstType in self.types
        "conversion-2" -> resisting(self, foe).isEmpty()
        "guard-swap" -> foe.sum(DEFENSES) <= self.sum(DEFENSES)
        "power-swap" -> foe.sum(ATTACKS) <= self.sum(ATTACKS)
        "psych-up" -> foe.stages.values.sum() <= self.stages.values.sum()
        "reflect-type" -> foe.types.toSet() == self.types.toSet() || foe.types.all { it == NO_TYPE }
        "role-play" -> self.shieldedAbility || !canPlay(self, foe) || foe.baseAbility in WITHOUT_EFFECT || foe.baseAbility in HINDERING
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
        METRONOME, ASSIST -> self.moves.map { Pokedex.move(it.id) }
            .none { it.damageClass != "status" && multiplierOf(it, self, foe) > 0 }
        COPYCAT -> attacks(state.lastMove)
        INSTRUCT -> true
        MIRROR_MOVE -> attacks(foe.lastMove)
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
