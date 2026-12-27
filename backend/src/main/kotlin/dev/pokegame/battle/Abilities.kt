package dev.pokegame.battle

import dev.pokegame.pokedex.Move

/** The ability of a Combatant whose own one does nothing for now */
internal const val NO_ABILITY = "none"

private const val CONTACT_CHANCE = 30
private const val TECHNICIAN_POWER = 60

/** Part of its maximum HP that touching a Rough Skin, and sleeping in front of Bad Dreams, takes away */
private const val SKIN_PART = 8
private const val DREAMS_PART = 8

internal const val FLOWER_GIFT = "flower-gift"
internal const val MUMMY = "mummy"
internal const val NORMALIZE = "normalize"
internal const val POISON_HEAL = "poison-heal"
internal const val PROTEAN = "protean"
internal const val SLOW_START = "slow-start"
internal const val STALL = "stall"
internal const val TRUANT = "truant"
internal const val WIND_RIDER = "wind-rider"
internal const val WONDER_GUARD = "wonder-guard"

/** Those that nothing changes, takes away nor keeps from working */
internal val PERMANENT = setOf(MULTITYPE, ZEN_MODE)

/** Those that go through the abilities in the way */
private val PIERCING = setOf("mold-breaker", "teravolt", "turboblaze")

/** Those that double the Attack */
internal val POWERFUL = setOf("huge-power", "pure-power")

/** A hit being worked out, as the abilities that change the damage see it */
internal data class Strike(
    val attacker: Combatant,
    val defender: Combatant,
    val type: String?,
    val physical: Boolean,
    /** By the types alone */
    val multiplier: Double,
    val weather: Weather? = null,
    /** The move it is of, if any */
    val move: String? = null,
    /** Whether it is the Defense, and not the Special Defense, that takes it */
    val onDefense: Boolean = physical,
)

/** A damaging move of [attacker] that has just hit the holder of an ability */
internal data class Hit(
    val attacker: SideId,
    val move: String,
    val critical: Boolean,
    /** None for Struggle, and for Natural Gift that of its berry */
    val type: String?,
    /** As it has been used, which is not always how it is in the Pokédex */
    val physical: Boolean,
)

/**
 * What one ability does, as hooks the battle calls. Those with none either do nothing in these
 * battles or are read by their id where their rule applies.
 */
internal class AbilityRules(
    /** When it comes out; [needsFoe] ones wait until there is somebody in front */
    val entry: (BattleTurn.(SideId) -> Unit)? = null,
    val needsFoe: Boolean = false,
    val blocksStatus: Set<Status> = emptySet(),
    /** The stats the other side cannot lower */
    val blocksDrops: Set<Stat> = emptySet(),
    val blocksIntimidate: Boolean = false,
    /** Whether a move of the other side does nothing to it, and what it gets instead */
    val immuneTo: ((Move, Combatant) -> Boolean)? = null,
    /** The same, when it also depends on who uses it, who comes first, and on the weather */
    val wards: ((Move, Combatant, Combatant, Weather?) -> Boolean)? = null,
    val absorbed: BattleTurn.(SideId) -> Unit = { message(MessageKey.NO_EFFECT, it) },
    /** The type it powers up with little HP left */
    val pinch: String? = null,
    /** What multiplies its attack and the damage it takes */
    val attack: (Strike) -> Double = { 1.0 },
    val taken: (Strike) -> Double = { 1.0 },
    /** What multiplies the power of its own move */
    val power: (BattleTurn.(SideId, Move, Int) -> Double)? = null,
    val damaged: (BattleTurn.(SideId, Hit) -> Unit)? = null,
    /** Whether the Pokémon in front cannot leave */
    val traps: ((Combatant) -> Boolean)? = null,
    /** At the end of each turn it is out */
    val turnEnd: (BattleTurn.(SideId) -> Unit)? = null,
    /** What multiplies the stages its stats go up or down by, whoever does it */
    val stages: Int = 1,
    /** What it adds to the priority of its own moves, and to the critical rate of its hits */
    val hastens: ((Move) -> Int)? = null,
    val critRate: Int = 0,
    /** Gives back the status moves a Magic Coat would */
    val bounces: Boolean = false,
    /** Nothing drags it out of the battle */
    val anchored: Boolean = false,
    /** The form it gives to the species that have others */
    val shape: Shape? = null,
)

/** Whether it takes [move], used by [attacker] on [holder], instead of being hit by it */
internal fun AbilityRules.takes(move: Move, attacker: Combatant, holder: Combatant, weather: Weather?): Boolean =
    immuneTo?.invoke(move, holder) == true || wards?.invoke(move, attacker, holder, weather) == true

/** Those a Mold Breaker goes through */
private val BREAKABLE = setOf(
    "battle-armor", "big-pecks", "clear-body", "contrary", "damp", "dry-skin", "filter", "flash-fire", FLOWER_GIFT,
    "friend-guard", "heatproof", "heavy-metal", "hyper-cutter", "illuminate", "immunity", "inner-focus", "insomnia", "keen-eye",
    "leaf-guard", "levitate", "light-metal", "lightning-rod", "limber", "magic-bounce", "magma-armor", "marvel-scale",
    "motor-drive", "multiscale", "oblivious",
    "overcoat", "own-tempo", "sand-veil", "sap-sipper", "shell-armor", "shield-dust", "simple", "snow-cloak", "solid-rock", "soundproof",
    "sticky-hold", "storm-drain", "sturdy", "suction-cups", "tangled-feet", "telepathy", "thick-fat", "unaware", "vital-spirit", "volt-absorb",
    "water-absorb", "water-veil", "white-smoke", WIND_RIDER, WONDER_GUARD, "wonder-skin",
)

/** The ability of this one while [attacker] uses a move on it */
internal fun Combatant.abilityAgainst(attacker: Combatant): String =
    if (attacker.piercing && ability in BREAKABLE && !shieldedAbility) NO_ABILITY else ability

private val Combatant.piercing: Boolean get() = ability in PIERCING || Volatile.PIERCING in volatiles

internal val Combatant.rules: AbilityRules? get() = ABILITIES[ability]

/** What the ability of this one does while [attacker] uses a move on it */
internal fun Combatant.rulesAgainst(attacker: Combatant): AbilityRules? = ABILITIES[abilityAgainst(attacker)]

/** A third of its HP or less */
internal val Combatant.pinched: Boolean get() = hp * 3 <= stats.hp

/** Whether the ability in front keeps the active Pokémon of [side] from leaving */
fun BattleState.trappedByAbility(side: SideId): Boolean {
    val trapper = team(side.other).current
    val trapped = team(side).current
    return !trapper.fainted && "ghost" !in trapped.types && trapper.rules?.traps?.invoke(trapped) == true
}

/** Whether the active Pokémon of [side] cannot be switched, by a move or by an ability; a Shed Shell always lets it */
fun BattleState.trapped(side: SideId): Boolean =
    team(side).current.aloft ||
        (!team(side).current.carries(SHED_SHELL) &&
            (team(side).current.trapped || trappedByAbility(side) || lockedIn(side)))

/** A Fairy Lock keeps everybody there but the Ghosts */
private fun BattleState.lockedIn(side: SideId): Boolean = Room.FAIRY_LOCK in rooms && "ghost" !in team(side).current.types

/** Run Away always gets away, unless it is up in the air */
fun BattleState.fleeBlocked(): Boolean =
    player.current.aloft || (trappedByAbility(SideId.PLAYER) || (player.current.bound && player.current.trapped) || lockedIn(SideId.PLAYER)) &&
        player.current.ability != "run-away"

private fun pinch(type: String) = AbilityRules(
    pinch = type,
    attack = { if (it.type == type && it.attacker.pinched) 1.5 else 1.0 },
)

/** Contact may give [status] to the attacker */
private fun contactStatus(status: Status) = AbilityRules(
    damaged = { side, hit ->
        if (touches(active(hit.attacker), hit.move) && chance(CONTACT_CHANCE)) afflict(side, hit.attacker, status)
    },
)

private fun immuneToStatus(vararg statuses: Status) = AbilityRules(blocksStatus = statuses.toSet())

private fun keepsStats(vararg stats: Stat) = AbilityRules(blocksDrops = stats.toSet())

/** Takes a move of [type] and recovers a quarter of its HP */
private fun drinks(type: String, taken: (Strike) -> Double = { 1.0 }) = AbilityRules(
    immuneTo = { move, _ -> move.type == type },
    absorbed = { side -> if (!heal(side, active(side).stats.hp / 4)) message(MessageKey.NO_EFFECT, side) },
    taken = taken,
)

/** Takes a move of [type], which raises its [stat] */
private fun growsOn(type: String, stat: Stat) = growsOn(stat) { it.type == type }

/** The same with any move that [feeds] it */
private fun growsOn(stat: Stat, entry: (BattleTurn.(SideId) -> Unit)? = null, feeds: (Move) -> Boolean) = AbilityRules(
    entry = entry,
    immuneTo = { move, _ -> feeds(move) },
    absorbed = { side ->
        if (active(side).canRaise(stat)) boost(side, listOf(stat to 1), side) else message(MessageKey.NO_EFFECT, side)
    },
)

/** Raises [stat] of the holder when [triggers] */
private fun raisesWhenHit(stat: Stat, triggers: (Hit) -> Boolean) = AbilityRules(
    damaged = { side, hit -> if (triggers(hit)) trigger(side, stat, 1) },
)

/** Its attacks are stronger with [status], the [physical] ones or the rest */
private fun strongerWith(statuses: Set<Status>, physical: Boolean) =
    AbilityRules(attack = { if (it.physical == physical && it.attacker.status in statuses) 1.5 else 1.0 })

/** Whoever touches it loses HP */
private fun pricks() = AbilityRules(
    damaged = { side, hit -> if (touches(active(hit.attacker), hit.move)) prick(side, hit.attacker, SKIN_PART) },
)

private fun doublesAttack() = AbilityRules(attack = { if (it.usesAttack) 2.0 else 1.0 })

/** A physical hit with its own Attack, and not with the Defense that a Body Press hits with */
private val Strike.usesAttack: Boolean get() = physical && move != BODY_PRESS

private fun toughens() = AbilityRules(taken = { if (it.multiplier > 1) 0.75 else 1.0 })

private fun announces(key: MessageKey) = AbilityRules(
    entry = { side ->
        announce(side)
        message(key, side)
    },
)

private fun powers(multiplier: Double, flag: String) =
    AbilityRules(power = { _, move, _ -> if (MoveFlags.has(move.id, flag)) multiplier else 1.0 })

private fun brings(weather: Weather) = AbilityRules(
    entry = { side ->
        if (canSet(weather)) {
            announce(side)
            setWeather(weather, side)
        }
    },
)

private fun brings(terrain: Terrain) = AbilityRules(
    entry = { side ->
        if (state.terrain?.id != terrain) {
            announce(side)
            setTerrain(terrain, side)
        }
    },
)

/**
 * Do nothing here, as there are no doubles nor anything to find after a battle. They are listed so that a new
 * ability of the catalog cannot be forgotten.
 */
internal val WITHOUT_EFFECT = setOf(
    "friend-guard", "healer", "honey-gather", "telepathy",
)

/** Read by their id where their rule applies: damage, speed, accuracy and the turn */
private val BY_ID = listOf(
    "adaptability", "battle-armor", "competitive", "compound-eyes", "damp", "defiant", "early-bird",
    "infiltrator", "liquid-ooze", "magic-guard", "moxie", "natural-cure", "no-guard", "poison-touch", "quick-feet",
    "regenerator",
    "rock-head", "run-away", "serene-grace", "shed-skin", "shell-armor", "shield-dust", "skill-link",
    "sniper", "stench", "steadfast", "synchronize", "tangled-feet", "tinted-lens", "unaware",
    "wonder-skin",
    // The turn, the types and the poison
    POISON_HEAL, PROTEAN, STALL, "color-change", "victory-star",
    // Weather
    "chlorophyll", "swift-swim", "leaf-guard", "hydration", "rain-dish", "ice-body", "snow-cloak", "sand-veil",
    "sand-rush", "slush-rush",
    // Items
    "gluttony", "harvest", "heavy-metal", KLUTZ, "light-metal", PICKPOCKET, "pickup", STICKY_HOLD, "unburden",
    // Only for Gear Up, as there are no doubles
    "minus", "plus",
)

/** Every ability of the catalog, and those no species of it has yet */
internal val ABILITIES: Map<String, AbilityRules> = buildMap {
    (WITHOUT_EFFECT + BY_ID).forEach { put(it, AbilityRules()) }

    put("blaze", pinch("fire"))
    put("torrent", pinch("water"))
    put("overgrow", pinch("grass"))
    put("swarm", pinch("bug"))

    put("static", contactStatus(Status.PARALYSIS))
    put("flame-body", contactStatus(Status.BURN))
    put("poison-point", contactStatus(Status.POISON))
    put("effect-spore", AbilityRules(damaged = { side, hit -> spores(side, hit) }))
    put("cute-charm", AbilityRules(damaged = { side, hit -> charm(side, hit) }))
    put("cursed-body", AbilityRules(damaged = { side, hit -> curse(side, hit) }))
    put("aftermath", AbilityRules(damaged = { side, hit -> aftermath(side, hit) }))

    put("justified", raisesWhenHit(Stat.ATTACK) { it.type == "dark" })
    put("rattled", raisesWhenHit(Stat.SPEED) { it.type == "dark" || it.type == "ghost" || it.type == "bug" })
    put(
        "anger-point",
        AbilityRules(
            damaged = { side, hit ->
                if (hit.critical) trigger(side, Stat.ATTACK, BattleConfig.MAX_STAGE - active(side).stage(Stat.ATTACK))
            },
        ),
    )
    put(
        "weak-armor",
        AbilityRules(
            damaged = { side, hit ->
                if (hit.physical && !active(side).fainted) {
                    announce(side)
                    boost(side, listOf(Stat.DEFENSE to -1, Stat.SPEED to 2), side)
                }
            },
        ),
    )

    put("immunity", immuneToStatus(Status.POISON, Status.BAD_POISON))
    put("insomnia", immuneToStatus(Status.SLEEP))
    put("vital-spirit", immuneToStatus(Status.SLEEP))
    put("limber", immuneToStatus(Status.PARALYSIS))
    put("water-veil", immuneToStatus(Status.BURN))
    put("magma-armor", immuneToStatus(Status.FREEZE))
    put("own-tempo", AbilityRules(blocksStatus = setOf(Status.CONFUSION), blocksIntimidate = true))
    put("oblivious", AbilityRules(blocksIntimidate = true, immuneTo = { move, _ -> move.id == ATTRACT || move.id == CAPTIVATE }))
    put("inner-focus", AbilityRules(blocksIntimidate = true))
    put("scrappy", AbilityRules(blocksIntimidate = true))

    listOf("clear-body", "white-smoke").forEach { put(it, AbilityRules(blocksDrops = Stat.entries.toSet())) }
    put("big-pecks", keepsStats(Stat.DEFENSE))
    put("hyper-cutter", keepsStats(Stat.ATTACK))
    put("keen-eye", keepsStats(Stat.ACCURACY))
    put("illuminate", keepsStats(Stat.ACCURACY))

    put(
        "levitate",
        AbilityRules(
            immuneTo = { move, self ->
                move.type == "ground" && move.damageClass != "status" && !self.broughtDown
            },
        ),
    )
    // It also holds on with 1 HP, which is where the damage is dealt
    put("sturdy", AbilityRules(immuneTo = { move, _ -> move.knocksOut }))
    put("soundproof", AbilityRules(immuneTo = { move, _ -> MoveFlags.has(move.id, "sound") }))
    put("overcoat", AbilityRules(immuneTo = { move, _ -> MoveFlags.has(move.id, "powder") }))
    put("volt-absorb", drinks("electric"))
    put("water-absorb", drinks("water"))
    put("dry-skin", drinks("water") { if (it.type == "fire") 1.25 else 1.0 })

    put("drought", brings(Weather.SUN))
    put("drizzle", brings(Weather.RAIN))
    put("sand-stream", brings(Weather.SANDSTORM))
    put("snow-warning", brings(Weather.SNOW))
    put("primordial-sea", brings(Weather.HEAVY_RAIN))
    put("desolate-land", brings(Weather.EXTREME_SUN))
    put("delta-stream", brings(Weather.STRONG_WINDS))
    put("electric-surge", brings(Terrain.ELECTRIC))
    put("grassy-surge", brings(Terrain.GRASSY))
    put("misty-surge", brings(Terrain.MISTY))
    put("psychic-surge", brings(Terrain.PSYCHIC))
    listOf("cloud-nine", "air-lock").forEach { put(it, AbilityRules(entry = { side -> announce(side) })) }
    put(
        "solar-power",
        AbilityRules(attack = { if (!it.physical && it.weather?.sunny == true) 1.5 else 1.0 }),
    )
    put(
        "sand-force",
        AbilityRules(
            attack = {
                val favoured = it.type == "rock" || it.type == "ground" || it.type == "steel"
                if (favoured && it.weather == Weather.SANDSTORM) 1.3 else 1.0
            },
        ),
    )
    put("lightning-rod", growsOn("electric", Stat.SPECIAL_ATTACK))
    put("sap-sipper", growsOn("grass", Stat.ATTACK))
    put("storm-drain", growsOn("water", Stat.SPECIAL_ATTACK))
    put("motor-drive", growsOn("electric", Stat.SPEED))
    put(
        WIND_RIDER,
        growsOn(Stat.ATTACK, entry = { if (Barrier.TAILWIND in state.side(it).barriers) trigger(it, Stat.ATTACK, 1) }) {
            MoveFlags.has(it.id, "wind")
        },
    )
    put(
        "flash-fire",
        AbilityRules(
            immuneTo = { move, _ -> move.type == "fire" },
            absorbed = { side -> kindle(side) },
            attack = { if (it.type == "fire" && it.attacker.flashFired) 1.5 else 1.0 },
        ),
    )

    put("guts", AbilityRules(attack = { if (it.physical && it.attacker.status != null) 1.5 else 1.0 }))
    put("hustle", AbilityRules(attack = { if (it.physical) 1.5 else 1.0 }))
    POWERFUL.forEach { put(it, doublesAttack()) }
    put("toxic-boost", strongerWith(setOf(Status.POISON, Status.BAD_POISON), physical = true))
    put("flare-boost", strongerWith(setOf(Status.BURN), physical = false))
    put("sharpness", AbilityRules(attack = { if (it.move != null && MoveFlags.has(it.move, "slicing")) 1.5 else 1.0 }))
    put(NORMALIZE, AbilityRules(attack = { if (normalizes(it.move)) 1.2 else 1.0 }))
    put("defeatist", AbilityRules(attack = { if (it.attacker.halfway() && it.move != BODY_PRESS) 0.5 else 1.0 }))
    put(
        SLOW_START,
        AbilityRules(
            entry = { startSlowly(it) },
            attack = { if (it.usesAttack && it.attacker.slowed) 0.5 else 1.0 },
            turnEnd = { speedUp(it) },
        ),
    )
    put("thick-fat", AbilityRules(taken = { if (it.type == "fire" || it.type == "ice") 0.5 else 1.0 }))
    put("heatproof", AbilityRules(taken = { if (it.type == "fire") 0.5 else 1.0 }))
    listOf("filter", "solid-rock").forEach { put(it, toughens()) }
    put("multiscale", AbilityRules(taken = { if (it.defender.hp >= it.defender.stats.hp) 0.5 else 1.0 }))
    // Its boost is to the defense, which is worked out on the damage
    put("marvel-scale", AbilityRules(taken = { if (it.physical && it.defender.status != null) 2.0 / 3 else 1.0 }))

    put("iron-fist", powers(1.2, "punch"))
    put("reckless", powers(1.2, "recoil"))
    put("sheer-force", powers(1.3, "secondary"))
    put("technician", AbilityRules(power = { _, _, power -> if (power <= TECHNICIAN_POWER) 1.5 else 1.0 }))
    put("analytic", AbilityRules(power = { side, _, _ -> if (movesLast(side)) 1.3 else 1.0 }))
    put("rivalry", AbilityRules(power = { side, _, _ -> rivalry(active(side), active(side.other)) }))

    put("arena-trap", AbilityRules(traps = { it.grounded }))
    put("magnet-pull", AbilityRules(traps = { "steel" in it.types }))
    // Two of them would never let each other go
    put("shadow-tag", AbilityRules(traps = { it.ability != "shadow-tag" }))

    put(SIMPLE, AbilityRules(stages = 2))
    put("contrary", AbilityRules(stages = -1))
    put("speed-boost", AbilityRules(turnEnd = { if (it !in arrived) trigger(it, Stat.SPEED, 1) }))
    put("moody", AbilityRules(turnEnd = { swing(it) }))
    put(PRANKSTER, AbilityRules(hastens = { if (it.damageClass == "status") 1 else 0 }))
    put("super-luck", AbilityRules(critRate = 1))
    put("magic-bounce", AbilityRules(bounces = true))
    put("suction-cups", AbilityRules(anchored = true))

    put("intimidate", AbilityRules(entry = { intimidate(it) }, needsFoe = true))
    put("download", AbilityRules(entry = { download(it) }, needsFoe = true))
    put("trace", AbilityRules(entry = { trace(it) }, needsFoe = true))
    put("forewarn", AbilityRules(entry = { forewarn(it) }, needsFoe = true))
    put("anticipation", AbilityRules(entry = { anticipate(it) }, needsFoe = true))
    put("imposter", AbilityRules(entry = { impersonate(it) }, needsFoe = true))
    put("frisk", AbilityRules(entry = { frisk(it) }, needsFoe = true))
    put("unnerve", announces(MessageKey.UNNERVES))
    put("mold-breaker", announces(MessageKey.MOLD_BREAKER))
    put("pressure", announces(MessageKey.PRESSURE))
    put("neutralizing-gas", AbilityRules(entry = { releaseGas(it) }))
    put("teravolt", announces(MessageKey.BURSTING_AURA))
    put("turboblaze", announces(MessageKey.BLAZING_AURA))

    listOf("rough-skin", "iron-barbs").forEach { put(it, pricks()) }
    put(MUMMY, AbilityRules(damaged = { side, hit -> wrap(side, hit) }))
    put(WONDER_GUARD, AbilityRules(wards = ::wardsOff))
    put(TRUANT, AbilityRules(entry = { side -> if (active(side).acted && side !in arrived && hasActed(side)) loaf(side) }))
    put(
        "bad-dreams",
        AbilityRules(turnEnd = { if (active(it.other).status == Status.SLEEP) prick(it, it.other, DREAMS_PART) }),
    )

    put("forecast", AbilityRules(shape = SHAPES["forecast"]))
    put(MULTITYPE, AbilityRules(shape = SHAPES[MULTITYPE]))
    put(ZEN_MODE, AbilityRules(shape = SHAPES[ZEN_MODE], turnEnd = { settleForm(it, atTurnEnd = true) }))
    put(
        FLOWER_GIFT,
        AbilityRules(
            shape = SHAPES[FLOWER_GIFT],
            attack = { if (it.usesAttack && it.attacker.blossoms(it.weather)) 1.5 else 1.0 },
            // Its boost is to the Special Defense, which is worked out on the damage
            taken = { if (!it.onDefense && it.defender.blossoms(it.weather)) 2.0 / 3 else 1.0 },
        ),
    )
    put(ILLUSION, AbilityRules(damaged = { side, _ -> unmask(side) }))
}
