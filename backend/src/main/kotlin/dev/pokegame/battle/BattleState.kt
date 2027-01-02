package dev.pokegame.battle

import dev.pokegame.items.GlobalItem
import dev.pokegame.captures.NewPokemon
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class SideId {
    PLAYER,
    RIVAL,
    ;

    val other: SideId get() = if (this == PLAYER) RIVAL else PLAYER
}

/** [CONFUSION] is kept apart from the others, as it goes on top of any of them */
@Serializable
enum class Status { BURN, PARALYSIS, SLEEP, POISON, BAD_POISON, FREEZE, CONFUSION }

/** The stats a move may raise or lower, named as in PokeAPI */
@Serializable
enum class Stat(val id: String) {
    ATTACK("attack"),
    DEFENSE("defense"),
    SPECIAL_ATTACK("specialAttack"),
    SPECIAL_DEFENSE("specialDefense"),
    SPEED("speed"),
    ACCURACY("accuracy"),
    EVASION("evasion"),
}

@Serializable
data class BattleMove(val id: String, val pp: Int, val maxPp: Int)

/** Why the next turn of a Pokémon is already decided */
@Serializable
enum class LockKind { RECHARGE, CHARGE, RAMPAGE, UPROAR, ROLLOUT, BIDE }

/** [turns] are the ones left after the current one, for the moves that go on by themselves */
@Serializable
data class Lock(val kind: LockKind, val move: String, val turns: Int = 0)

/** Small things a move leaves on who is out */
@Serializable
enum class Volatile {
    /** It is the one who sang the Perish Song it counts down */
    SINGER,
    MINIMIZED,
    CURLED,
    CHARGED,
    GROUNDED,
    ROOSTING,

    /** Under Gravity, which everybody that is out is */
    HEAVY,

    /** In a Magic Room, as everybody that is out is, so what it holds does nothing */
    SPELLBOUND,

    /** It has lost what it held while its Unburden worked */
    UNBURDENED,

    /** It has used Rage, and each hit makes it angrier until it does something else */
    RAGING,

    /** Some of its stats have been lowered in this turn */
    LOWERED,

    /** Some of its stats have been raised in this turn */
    RAISED,

    /** After a Glaive Rush, everything hits it and twice as hard until it acts again */
    EXPOSED,

    /** Its beak burns who touches it, and its shell waits for a physical hit or has taken it, until it moves */
    HEATED,
    TRAP_SET,
    TRAP_SPRUNG,

    /** The move it is using goes through abilities, or touches although it usually does not */
    PIERCING,
    TOUCHING,

    /** It has got ahead of another one with Me First, so what it uses is stronger */
    HASTENED,

    /** It is a Prankster and has chosen a status move, which the Dark types see coming */
    EAGER,

    /** Neither its Ghost type, or its Dark one, nor its evasion protect it any more */
    IDENTIFIED,
    EYED,

    /** Covered in tar, fire hits it twice as hard */
    TARRED,

    /** Its Attack and its Defense are swapped */
    TRICKED,

    /** What it uses in this turn is Electric, or explodes if it is of Fire */
    ELECTRIFIED,
    POWDERED,

    /** It cannot leave after its own No Retreat, or while who has it in an Octolock is there */
    CORNERED,
    OCTOLOCKED,

    /** It may not choose the same move twice in a row */
    TORMENTED,

    /** It loses HP while it sleeps */
    HAVING_NIGHTMARES,

    /** Whoever knocks it out with a move loses the PP of it, until it acts again */
    GRUDGING,

    /** A Truant one that has just done something, so it loses its next turn */
    LOAFING,

    /** Its Protean has already changed its type since it came out */
    RECOLOURED,

    /** Disguised by its Illusion, something has not affected it as it should have, so the rival no longer believes it */
    SUSPECTED,
    ;

    /** Only there while a move is being used */
    val passing: Boolean get() = this == PIERCING || this == TOUCHING || this == HASTENED || this == EAGER

    /** Only there until its holder moves */
    val readying: Boolean get() = this == HEATED || this == TRAP_SET || this == TRAP_SPRUNG
}

/** The member of the team of [side] at [index], who came to the battle with an item */
@Serializable
data class ItemOwner(val side: SideId, val index: Int)

/** An [item] a Pokémon has used up in that [turn] and may be had back, and [owner], who brought it */
@Serializable
data class UsedItem(val item: String, val owner: ItemOwner, val turn: Int)

/** What Transform took over from a Pokémon of [pokemonId]; [moves] and [stats] are its own, to get them back */
@Serializable
data class Transformation(
    val pokemonId: Int,
    val shiny: Boolean,
    val ability: String,
    val moves: List<BattleMove>,
    val stats: StatBlock,
    /** The one it was in, which is what it looks like */
    val form: Form? = null,
)

/** Mimic, as it was in [slot] before turning into another move */
@Serializable
data class Mimicked(val slot: Int, val own: BattleMove) {
    fun restored(moves: List<BattleMove>): List<BattleMove> =
        moves.mapIndexed { index, move -> if (index == slot) own else move }
}

/** The last move of the holder of a Metronome, and how many [times] in a row it has worked */
@Serializable
data class Insisting(val move: String, val times: Int = 0)

/** A move Disable or Cursed Body keep from being chosen for [turns] more */
@Serializable
data class Disabled(val move: String, val turns: Int)

/** A Pokémon in a battle. [pokemon] is the copy as it is now: level, experience and species. */
@Serializable
data class Combatant(
    val pokemon: NewPokemon,
    val stats: StatBlock,
    val hp: Int,
    val moves: List<BattleMove>,
    val status: Status? = null,
    /** Turns left asleep, or turns badly poisoned */
    val statusTurns: Int = 0,
    /** Turns left confused; 0 when it is not */
    val confusion: Int = 0,
    val stages: Map<Stat, Int> = emptyMap(),
    val transformed: Transformation? = null,
    val lock: Lock? = null,
    /** Turns left trapped by a move such as Wrap */
    val trapTurns: Int = 0,
    /** Who trapped it held a Binding Band, so it hurts more */
    val tightlyTrapped: Boolean = false,
    /** Whether it has had a turn since it came out, and the moves it has used since */
    val acted: Boolean = false,
    val usedMoves: Set<String> = emptySet(),
    /** Its last move missed or failed */
    val lastFailed: Boolean = false,
    /** Times a move has hit it in this battle, which stays when it leaves */
    val timesHit: Int = 0,
    /** Fury Cutters landed in a row */
    val furyCutter: Int = 0,
    val stockpile: Int = 0,
    val volatiles: Set<Volatile> = emptySet(),
    /** The ability copied by Trace */
    val abilityOverride: String? = null,
    /** Neutralizing Gas keeps its ability from doing anything */
    val suppressed: Boolean = false,
    /** Its entry ability waits for somebody to be in front */
    val entryPending: Boolean = false,
    /** Flash Fire has taken a Fire move since it came out */
    val flashFired: Boolean = false,
    /** Blaze and the like have already told of themselves since it came out */
    val pinchAnnounced: Boolean = false,
    val disabled: Disabled? = null,
    val infatuated: Boolean = false,
    /** Turns in a row it has protected itself, which makes the next one harder */
    val guardStreak: Int = 0,
    /** The last move it has used since it came out, whether it worked or not */
    val lastMove: String? = null,
    val encored: Encored? = null,
    /** Turns left without being able to use moves that do no damage */
    val tauntTurns: Int = 0,
    /** Nobody in front may use the moves it knows */
    val sealing: Boolean = false,
    val seeded: Boolean = false,
    val cursed: Boolean = false,
    /** Ends of turn left until a Yawn puts it to sleep, and until a Perish Song knocks it out */
    val drowsy: Int = 0,
    val perish: Int = 0,
    /** Whoever knocks it out with a move goes with it, until it acts again */
    val bonded: Boolean = false,
    /** Kept from leaving by Mean Look or Block, while who used it is there */
    val held: Boolean = false,
    /** Gastro Acid keeps its ability from doing anything */
    val abilityGone: Boolean = false,
    /** The types it has instead of its own */
    val typeOverride: List<String>? = null,
    /** The last move it has really used since it came out, which another one may have called */
    val lastUsed: String? = null,
    /** The type it had then, which something may have changed */
    val lastUsedType: String? = null,
    /** What each Stockpile has really raised, to lose it once they are spent */
    val stockpileRaises: Map<Stat, Int> = emptyMap(),
    /** It recovers HP at the end of each turn: with Aqua Ring, and with Ingrain, which also keeps it there */
    val aquaRing: Boolean = false,
    val rooted: Boolean = false,
    /** Turns left in the air by Magnet Rise */
    val levitating: Int = 0,
    /** Its critical hits are more likely, and for how many ends of turn they are certain */
    val focused: Boolean = false,
    val laserTurns: Int = 0,
    /** Ends of turn left without missing who is in front */
    val lockTurns: Int = 0,
    val mimicked: Mimicked? = null,
    /** The item it holds now. Whether it does anything is told by [workingItem] */
    val heldItem: String? = null,
    /** Who brought it, when it was not this one */
    val itemOwner: ItemOwner? = null,
    /** The other side knows what it holds, or that it holds nothing */
    val itemSeen: Boolean = false,
    /**
     * The abilities the other side has seen in this one, which it remembers for the whole battle. The one it has
     * now is known if it is among them
     */
    val seenAbilities: Set<String> = emptySet(),
    /** The last item it has spent in this battle, which both sides have seen */
    val spentItem: String? = null,
    /** The one it could get back with Recycle or Harvest, which stays when it leaves */
    val usedItem: UsedItem? = null,
    /** It has eaten a berry in this battle, so it can belch */
    val ateBerry: Boolean = false,
    /** Ends of turn left without what it holds doing anything */
    val embargo: Int = 0,
    /** A Micle Berry makes its next move more accurate */
    val aiming: Boolean = false,
    val insisting: Insisting? = null,
    /** What it has used first with a choice item since it came out */
    val choice: Choice? = null,
    /** The HP the hits have taken from it while it bides its time */
    val bide: Int = 0,
    /** Salt Cure takes HP from it at the end of each turn, until it leaves */
    val salted: Boolean = false,
    /** Ends of turn left covered in the syrup of who is in front, without being able to use sounds and to recover HP */
    val syrup: Int = 0,
    val silenced: Int = 0,
    val healBlock: Int = 0,
    /** The HP left of the Substitute in front of it */
    val substitute: Int = 0,
    /** Taken up by a Sky Drop, so it can do nothing until it is dropped */
    val aloft: Boolean = false,
    /** Times a Revival Blessing has brought it back in this battle */
    val revivals: Int = 0,
    /** Its stats before a move swapped or shared some of them */
    val naturalStats: StatBlock? = null,
    /** A type it has besides the others */
    val addedType: String? = null,
    /** The weight it has got rid of, in hectograms */
    val shed: Int = 0,
    /** Ends of turn left in the air because of a Telekinesis */
    val lifted: Int = 0,
    /** What it has out of here, when it fights at a lower level than its own */
    val real: Progress? = null,
    /** The other forms its species has in a battle, by their id: see [BattleForms] */
    val forms: Map<String, Form> = emptyMap(),
    /** The one it is in, if it is not its own, and its stats out of it when that one has others */
    val form: Form? = null,
    val formless: StatBlock? = null,
    /**
     * The member of its team its Illusion makes it look like. Once back it is still there, for as long as
     * the other side has no way to know that it was not that one: see [disguise]
     */
    val guise: Int? = null,
    /** Ends of turn left until a Slow Start gets going */
    val slowTurns: Int = 0,
) {
    /** The one it has now, also when it cannot work */
    val baseAbility: String get() = abilityOverride ?: transformed?.ability ?: pokemon.ability

    /** The one that works */
    val ability: String
        get() = if ((suppressed || abilityGone) && baseAbility !in PERMANENT) NO_ABILITY else baseAbility

    /** Those it has by itself or a move has given it, without any it has besides them */
    val ownTypes: List<String>
        get() = typeOverride ?: (if (transformed == null) form else transformed.form)?.types
            ?: Pokedex.species(transformed?.pokemonId ?: pokemon.pokemonId).types

    val types: List<String>
        get() {
            val types = ownTypes
            val now = if (Volatile.ROOSTING in volatiles) {
                types.filter { it != "flying" }.ifEmpty { listOf("normal") }
            } else {
                types
            }
            return if (addedType == null) now else now + addedType
        }
    val fainted: Boolean get() = hp <= 0

    /** Ghosts may always leave */
    val trapped: Boolean get() = (trapTurns > 0 || bound) && "ghost" !in types

    /** Kept there by something other than a move such as Wrap */
    val bound: Boolean
        get() = held || rooted || Volatile.CORNERED in volatiles || Volatile.OCTOLOCKED in volatiles

    /** Its level and the experience in it out of here, which are other ones when it fights at a lower level */
    val progress: Progress get() = real ?: Progress(pokemon.level, pokemon.experience)

    /** The [ownStats] it would have at the level of its [progress] */
    val realStats: StatBlock
        get() = real?.let { Pokedex.stats(pokemon.pokemonId, it.level, pokemon.nature, pokemon.points) } ?: ownStats

    /** The stats it has by itself, also while transformed, in another form or sharing them */
    val ownStats: StatBlock get() = transformed?.stats ?: formless ?: naturalStats ?: stats

    fun stage(stat: Stat): Int = stages[stat] ?: 0

    /** With these stats until it leaves */
    fun altered(change: (StatBlock) -> StatBlock): Combatant =
        copy(stats = change(stats), naturalStats = naturalStats ?: stats)

    /** With [types] instead of any other */
    fun retyped(types: List<String>): Combatant = copy(typeOverride = types, addedType = null)

    /** Without anything that only lasts while it is out */
    fun recalled(): Combatant = copy(
        stats = ownStats,
        moves = (transformed?.moves ?: moves).let { mimicked?.restored(it) ?: it },
        transformed = null,
        lock = null,
        trapTurns = 0,
        tightlyTrapped = false,
        acted = false,
        usedMoves = emptySet(),
        lastFailed = false,
        furyCutter = 0,
        stockpile = 0,
        volatiles = emptySet(),
        confusion = 0,
        stages = emptyMap(),
        statusTurns = if (status == Status.BAD_POISON) 0 else statusTurns,
        abilityOverride = null,
        suppressed = false,
        entryPending = false,
        flashFired = false,
        pinchAnnounced = false,
        disabled = null,
        infatuated = false,
        guardStreak = 0,
        lastMove = null,
        encored = null,
        tauntTurns = 0,
        sealing = false,
        seeded = false,
        cursed = false,
        drowsy = 0,
        perish = 0,
        bonded = false,
        held = false,
        abilityGone = false,
        typeOverride = null,
        lastUsed = null,
        lastUsedType = null,
        stockpileRaises = emptyMap(),
        aquaRing = false,
        rooted = false,
        levitating = 0,
        focused = false,
        laserTurns = 0,
        lockTurns = 0,
        mimicked = null,
        aiming = false,
        embargo = 0,
        insisting = null,
        choice = null,
        bide = 0,
        salted = false,
        syrup = 0,
        silenced = 0,
        healBlock = 0,
        substitute = 0,
        aloft = false,
        naturalStats = null,
        addedType = null,
        shed = 0,
        lifted = 0,
        form = null,
        formless = null,
        slowTurns = 0,
    ).inItsForm()
}

/** How far a Pokémon has got out of the battle it fights at a lower [level], and what is saved of it */
@Serializable
data class Progress(val level: Int, val experience: Int)

/** At that [level], or at the [cap] if it goes over it, which then only counts for its [Combatant.real] progress */
internal fun Combatant.at(level: Int, experience: Int, cap: Int?): Combatant = if (cap != null && level > cap) {
    copy(pokemon = pokemon.copy(level = cap, experience = 0), real = Progress(level, experience))
} else {
    copy(pokemon = pokemon.copy(level = level, experience = experience))
}

/** The same Pokémon ready to fight at the level of the [cap] if it is above it, with the moves it knows */
internal fun combatant(pokemon: NewPokemon, cap: Int?): Combatant {
    if (cap == null || pokemon.level <= cap) return combatant(pokemon)
    val real = Progress(pokemon.level, pokemon.experience)
    return combatant(pokemon.copy(level = cap, experience = 0)).copy(real = real)
}

/** A Pokémon ready to fight, with its HP and PP full and without the moves the battles cannot play */
fun combatant(pokemon: NewPokemon): Combatant {
    val moves = pokemon.moves.filter { it !in Pokedex.disabledMoves }
        .ifEmpty { Pokedex.movesAt(pokemon.pokemonId, pokemon.level) }
    val stats = Pokedex.stats(pokemon.pokemonId, pokemon.level, pokemon.nature, pokemon.points)
    val slots = moves.map { BattleMove(it, Pokedex.move(it).pp, Pokedex.move(it).pp) }
    return Combatant(
        pokemon,
        stats,
        stats.hp,
        slots,
        heldItem = pokemon.heldItem,
        forms = BattleForms.of(pokemon.pokemonId),
    ).inItsForm()
}

@Serializable
data class Team(val members: List<Combatant>, val active: Int = 0) {
    val current: Combatant get() = members[active]
    val beaten: Boolean get() = members.all { it.fainted }

    /** The members that may come out instead of the one fighting */
    val bench: List<Int> get() = members.indices.filter { it != active && !members[it].fainted }

    fun with(combatant: Combatant): Team =
        copy(members = members.mapIndexed { index, member -> if (index == active) combatant else member })
}

/** What multiplies the experience besides the formula: trade, lucky egg, not evolving, friendship, others */
@Serializable
data class ExperienceMultipliers(
    val trade: Double = 1.0,
    val luckyEgg: Double = 1.0,
    val notEvolving: Double = 1.0,
    val friendship: Double = 1.0,
    val other: Double = 1.0,
    /** The part of it for one that has not fought */
    val share: Double = 1.0,
) {
    val total: Double get() = trade * luckyEgg * notEvolving * friendship * other * share
}

/** The battle [number], from 1 to 5, of a league: [rival] is their key, the region and the id */
@Serializable
data class LeagueMatch(val rival: String, val number: Int)

/** The battle of a [round] of the tournament, from 1 to 4: the [rival] by their index in the bracket, and who they are */
@Serializable
data class TournamentMatch(val round: Int, val rival: Int, val name: String, val woman: Boolean)

/**
 * What the upgrades of the shiny shop change in the experience of a side: the percentage its Exp. Share gives to those
 * that have not fought, if not the usual one, and what multiplies it below [earlyUntilLevel].
 */
@Serializable
data class ExperienceUpgrades(val sharePercent: Int? = null, val earlyMultiplier: Int = 1, val earlyUntilLevel: Int = 0)

/** One of the other side that has given experience */
@Serializable
data class Defeated(val pokemonId: Int, val level: Int)

@Serializable
data class BattleRules(
    val opponent: OpponentKind,
    val difficulty: Difficulty = Difficulty.NORMAL,
    /** Only trainers pay, so it is null against a wild Pokémon */
    val trainer: TrainerCategory? = null,
    val canFlee: Boolean = false,
    val experience: ExperienceMultipliers = ExperienceMultipliers(),
    /** Without it nobody gains experience, and so nobody evolves */
    val givesExperience: Boolean = true,
    /** Balls can be thrown at the rival; null where they cannot */
    val catching: CatchRules? = null,
    /** The id of the [BattleZone] it is fought in, if any; it changes nothing by itself */
    val zone: String? = null,
    /** The percentage of extra money of the streak there was when it started */
    val moneyBonus: Int = 0,
    /** The id of the gym leader it is fought against, if any; it changes nothing by itself either */
    val leader: String? = null,
    /** The week of the weekly challenge it is, against that [leader] with another team; null when it is not one */
    val weekly: String? = null,
    /** Which of the five battles of the league it is, if any; nor does it */
    val league: LeagueMatch? = null,
    /** Which battle of the tournament it is, if any. The Pokémon of the player are lent, so nothing of them is saved */
    val tournament: TournamentMatch? = null,
    /** The one of the gyms and of the league, normal in any other battle */
    val gymDifficulty: GymDifficulty = GymDifficulty.NORMAL,
    /**
     * The global items of each side that were enabled when it started, which changing them does not touch. Null only
     * in the battles saved when they were still held, see [withGlobalItems]
     */
    val globalItems: Map<SideId, Set<GlobalItem>>? = null,
    /** Those of each side when it started, which buying them halfway does not touch */
    val upgrades: Map<SideId, ExperienceUpgrades> = emptyMap(),
) {
    fun upgradesOf(side: SideId): ExperienceUpgrades = upgrades[side] ?: ExperienceUpgrades()

    fun withUpgrades(player: ExperienceUpgrades, rival: ExperienceUpgrades = ExperienceUpgrades()) =
        copy(upgrades = mapOf(SideId.PLAYER to player, SideId.RIVAL to rival))

    fun has(side: SideId, item: GlobalItem): Boolean = item in globalItems?.get(side).orEmpty()

    fun withGlobalItems(player: Set<GlobalItem>, rival: Set<GlobalItem> = emptySet()) =
        copy(globalItems = mapOf(SideId.PLAYER to player, SideId.RIVAL to rival))

    /** The level the Pokémon of the player do not go over, if there is any */
    val levelCap: Int? get() = gymDifficulty.levelCap

    /** Both sides are played by people, so nothing is decided for the rival */
    val versus: Boolean get() = opponent == OpponentKind.FRIEND
}

/** A Future Sight, or a Doom Desire, on its way, thrown by the member at [user] of the other side */
@Serializable
data class FutureSight(val turns: Int, val user: Int, val move: String = BattleConfig.FUTURE_SIGHT)

/**
 * [REPLACING] waits for the player to choose who comes out, after a fainted one, a move that makes its
 * user leave or an item, or who a Revival Blessing is for; in a versus battle, for the sides in
 * [BattleState.replacing].
 */
@Serializable
enum class Phase { CHOOSING, REPLACING, ENDED }

/** For the player */
@Serializable
enum class Outcome { WON, LOST, FLED, CAUGHT }

/** A member of the player and one of the rival, by their indexes, that have been out against each other */
@Serializable
data class Matchup(val player: Int, val rival: Int)

@Serializable
data class BattleState(
    val player: Team,
    val rival: Team,
    val rules: BattleRules,
    val turn: Int = 1,
    val phase: Phase = Phase.CHOOSING,
    val outcome: Outcome? = null,
    /** Members of the player that went up a level, and so may evolve at the end */
    val levelledUp: Set<Int> = emptySet(),
    /** The same of the rival, only in a versus battle */
    val rivalLevelledUp: Set<Int> = emptySet(),
    /** Who has fought whom, which shares out the experience. Empty in the battles saved before it was kept */
    val faced: Set<Matchup> = emptySet(),
    /** In a versus battle, the sides that have to choose who comes out */
    val replacing: Set<SideId> = emptySet(),
    /** By the side that got the experience, those it was given for, in order: what the Camp gets it for too */
    val defeated: Map<SideId, List<Defeated>> = emptyMap(),
    /** Money of the Pay Days of the player, paid on winning */
    val coins: Int = 0,
    /** Only true in battles saved when the Amulet Coin was held, which had doubled the money already */
    val prizeDoubled: Boolean = false,
    /** The player has used Happy Hour, which doubles it once more */
    val happyHour: Boolean = false,
    /** By the side they are going to hit */
    val futures: Map<SideId, FutureSight> = emptyMap(),
    /** How many turns in a row Echoed Voice has been used, and the last one it was */
    val echo: Int = 0,
    val echoTurn: Int = 0,
    /** The last turn each side had a Pokémon faint */
    val faintTurns: Map<SideId, Int> = emptyMap(),
    val weather: WeatherState? = null,
    val terrain: TerrainState? = null,
    /** The barriers and hazards of each side */
    val sides: Map<SideId, SideState> = emptyMap(),
    /** Turns left of what is over the whole field */
    val rooms: Map<Room, Int> = emptyMap(),
    /** Sides whose next one gets what Baton Pass leaves */
    val passing: Set<SideId> = emptySet(),
    /** What is left of a turn stopped halfway by a Baton Pass or an item, until who comes out is chosen */
    val pending: Map<SideId, Action> = emptyMap(),
    /** What the sides in [pending] have been through in that turn: who flinched, and the last hit they took */
    val flinched: Set<SideId> = emptySet(),
    val struck: Map<SideId, Struck> = emptyMap(),
    /** Sides that had sent somebody out before that turn was stopped */
    val arrived: Set<SideId> = emptySet(),
    /** Who comes out is chosen between two turns, although the one leaving has not fainted */
    val turnOver: Boolean = false,
    /** Sides where the next one hurt that comes out is healed by a Healing Wish */
    val wishes: Set<SideId> = emptySet(),
    /** The same by a Lunar Dance, which also gives back the PP */
    val moonlit: Set<SideId> = emptySet(),
    /** The Wish each side is waiting for */
    val made: Map<SideId, MadeWish> = emptyMap(),
    /** Sides whose next one gets the Substitute a Shed Tail leaves */
    val shedding: Set<SideId> = emptySet(),
    /** Sides that are choosing who a Revival Blessing is for, which is somebody that has fainted */
    val reviving: Set<SideId> = emptySet(),
    /** The last move anybody has used, for Copycat */
    val lastMove: String? = null,
    /** The HP nothing done to the rival leaves it under, with Gentle Hit on against a wild one; 0 without it */
    val rivalFloor: Int = 0,
    /** The last Fusion Flare or Fusion Bolt that has worked */
    val fused: Fused? = null,
    /** Until the turn ends, the Normal moves are Electric because of Plasma Fists or Ion Deluge */
    val ionized: Boolean = false,
    /**
     * The members of the player whose own berry one of their team has used up, which a versus battle does
     * not count. Null only in the battles saved before the items could change hands, see [withBerries]
     */
    val eatenBerries: Set<Int>? = null,
    /** Those whose berry the user no longer has, which only who saves the battle looks at */
    val paidBerries: Set<Int> = emptySet(),
) {
    fun team(side: SideId): Team = if (side == SideId.PLAYER) player else rival

    fun levelledUp(side: SideId): Set<Int> = if (side == SideId.PLAYER) levelledUp else rivalLevelledUp

    /** The members of [side] that have been out against the one of the other side now in front */
    fun opponentsOf(side: SideId): Set<Int> {
        val front = team(side.other).active
        return if (side == SideId.PLAYER) {
            faced.filter { it.rival == front }.map { it.player }.toSet()
        } else {
            faced.filter { it.player == front }.map { it.rival }.toSet()
        }
    }
}

/** What one side does in a turn */
@Serializable
sealed interface Action {
    @Serializable
    @SerialName("move")
    data class UseMove(val move: String) : Action

    @Serializable
    @SerialName("switch")
    data class Switch(val index: Int) : Action

    @Serializable
    @SerialName("flee")
    data object Flee : Action

    /** Only at a wild Pokémon that can be caught; [quality] is what the browser says of the throw */
    @Serializable
    @SerialName("ball")
    data class ThrowBall(val ball: String, @SerialName("throw") val quality: ThrowQuality) : Action
}
