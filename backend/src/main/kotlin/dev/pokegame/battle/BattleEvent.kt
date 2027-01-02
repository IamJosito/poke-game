package dev.pokegame.battle

import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.Transient

/** Texts of the screen that no other event tells; the app writes them in its language */
@Serializable
enum class MessageKey {
    ASLEEP,
    FROZEN,
    PARALYZED,
    FLINCHED,
    HURT_ITSELF,
    /** No PP left in any move */
    NO_PP,
    NO_EFFECT,
    FAILED,
    FLED,
    /** It loses the turn after Hyper Beam */
    RECHARGING,
    CHARGING_SOLAR_BEAM,
    CHARGING_SKY_ATTACK,
    DUG_UNDERGROUND,
    DIVED,
    /** It comes back up without having attacked */
    SURFACED,
    /** It has stored power with Charge */
    CHARGED,
    TRAPPED,
    TRAP_ENDED,
    FREED_BY_SPIN,
    LOST_FOCUS,
    STATS_CLEARED,
    /** Sent out by a move of the other side */
    DRAGGED_OUT,
    FUTURE_SIGHT_USED,
    FUTURE_SIGHT_HIT,
    /** A flying one brought down by Smack Down */
    GROUNDED,
    COINS,
    STAT_NOT_LOWERED,
    /** Sturdy leaves it at 1 HP */
    ENDURED,
    ANTICIPATES,
    /** With the move it is wary of */
    FOREWARNED,
    /** With the ability it has copied */
    TRACED,
    MOLD_BREAKER,
    PRESSURE,
    NEUTRALIZING_GAS,
    GAS_ENDED,
    /** With the move that cannot be chosen */
    DISABLED,
    DISABLE_ENDED,
    INFATUATED,
    IN_LOVE,
    IMMOBILIZED_BY_LOVE,
    /** Haze, for both sides */
    ALL_STATS_CLEARED,
    /** With the move Gravity does not let it use */
    GRAVITY_STOPS,
    /** Protect and Detect: getting ready and stopping a move */
    SHIELD_UP,
    SHIELDED,
    /** Ready to endure */
    BRACED,
    QUICK_GUARD_UP,
    QUICK_GUARD_HELD,
    WIDE_GUARD_UP,
    WIDE_GUARD_HELD,
    FELL_FOR_FEINT,
    /** A Roar ends the battle with a wild Pokémon */
    DRIVEN_AWAY,
    /** What a move leaves on its target, with the move it is about if there is one */
    SEEDED,
    SEED_GONE,
    CURSED,
    DROWSY,
    TAUNTED,
    TAUNT_ENDED,
    ENCORED,
    ENCORE_ENDED,
    ABILITY_GONE,
    /** Its ability is now Insomnia */
    WORRIED,
    SOAKED,
    CANNOT_LEAVE,
    /** With the move and the PP it has lost */
    SPITED,
    /** Of who does it to the one in front */
    SEALING,
    BOND_READY,
    BOND_TAKES,
    /** Everybody out has heard it, and then the turns each one has left */
    PERISH_SONG,
    PERISH_COUNT,
    /** With the move it was about to use and cannot */
    DISABLED_STOPS,
    TAUNT_STOPS,
    SEAL_STOPS,
    NO_PP_LEFT,
    /** A one-hit knockout */
    OHKO,
    /** What a move leaves on its own user */
    AQUA_RING,
    INGRAINED,
    /** Its roots do not let a move send it out */
    ROOTED,

    /** Its ability keeps it from being dragged out */
    ANCHORED,
    MAGNET_RISE,
    MAGNET_RISE_ENDED,
    PUMPED,
    CONCENTRATING,
    /** Of who aims to the one in front */
    LOCKED_ON,
    AROMATHERAPY,
    STOCKPILE_ENDED,
    /** Who comes out finds the Healing Wish left for it */
    WISH_GRANTED,
    BELLY_DRUM,
    /** Of who copies or swaps to the one in front */
    STATS_COPIED,
    GUARD_SWAPPED,
    POWER_SWAPPED,
    TYPE_COPIED,
    /** With its new type */
    TYPE_CHANGED,
    /** With the ability it has copied */
    ABILITY_COPIED,
    /** With the move it has learnt */
    MIMICKED,
    /** With the move and the PP a berry has given it back */
    PP_RESTORED,
    /** Its next move will be more accurate */
    AIMING,
    /** A berry makes it go first */
    RUSHES,
    /** The Sticky Barb of the other side is now its own */
    BARB_STUCK,
    /** An ability does not let go of what it holds */
    ITEM_KEPT,
    EMBARGOED,
    EMBARGO_ENDED,
    /** Of who invites everybody to eat their berries */
    TEATIME,
    /** Of who is in front of the ones that dare not eat them */
    UNNERVES,
    /** With how strong it is, from 4 to 10 */
    MAGNITUDE,
    /** Fickle Beam at twice its power */
    ALL_OUT,
    /** A hit makes angrier who has used Rage */
    RAGING,
    /** Burn Up leaves it without its Fire type */
    BURNT_OUT,
    /** Double Shock leaves it without its Electric type */
    ELECTRICITY_SPENT,
    /** It takes the hits of the turn to give them back later */
    BIDING,
    /** Before anybody moves: Beak Blast and Shell Trap, and when nothing has set the trap off */
    HEATING_BEAK,
    SETTING_TRAP,
    TRAP_UNSPRUNG,
    DOOM_DESIRE_USED,
    DOOM_DESIRE_HIT,
    /** A move from hyperspace goes through what protected it */
    GUARD_BROKEN,
    /** Of who takes them from the one in front */
    STATS_STOLEN,
    /** Neither who does it nor the one in front */
    NEITHER_LEAVES,
    /** For both sides, until the turn ends */
    ION_DELUGE,
    SALTED,
    SYRUPED,
    /** At the end of each turn, before it loses Speed */
    SYRUP_SLOWS,
    SILENCED,
    HEAL_BLOCKED,
    HEAL_BLOCK_ENDED,
    /** With the move it was about to use and cannot */
    SILENCE_STOPS,
    HEAL_BLOCK_STOPS,
    /** The first turn of the moves that need two, each one with its own, as the screen knows them by it */
    SPRANG_UP,
    FLEW_UP,
    VANISHED_PHANTOM,
    VANISHED_SHADOW,
    CHARGING_ELECTRO_SHOT,
    CHARGING_FREEZE_SHOCK,
    CHARGING_GEOMANCY,
    CHARGING_ICE_BURN,
    CHARGING_METEOR_BEAM,
    CHARGING_RAZOR_WIND,
    CHARGING_SOLAR_BLADE,
    TUCKED_HEAD,
    /** Of who takes the one in front up with a Sky Drop */
    TAKEN_UP,
    /** Too heavy to be taken up */
    TOO_HEAVY,
    /** Up in the air it can do nothing */
    HELD_ALOFT,
    /** Whoever had it up in the air is no longer able to drop it */
    LET_GO,
    /** As [SURFACED], from the air and from nowhere */
    CAME_DOWN,
    REAPPEARED,
    CRAFTY_SHIELD_UP,
    CRAFTY_SHIELD_HELD,
    MAT_BLOCK_UP,
    MAT_BLOCK_HELD,
    /** Magic Coat, and with the move it gives back */
    COAT_UP,
    GIVEN_BACK,
    /** Snatch, and with the move it steals */
    LYING_IN_WAIT,
    SNATCHED,
    /** The one of Chilly Reception */
    JOKE,
    WISH_FULFILLED,
    /** Who comes out finds the Lunar Dance danced for it */
    MOON_GRANTED,
    /** Autotomize makes it lighter */
    WEIGHT_LOST,
    /** Of who swaps or shares something with the one in front, but for the last one, which is by itself */
    STATS_SWAPPED,
    GUARD_SPLIT,
    POWER_SPLIT,
    SPEED_SWAPPED,
    PAIN_SPLIT,
    ATTACK_AND_DEFENSE_SWAPPED,
    /** It cannot leave any more because of its own move */
    NO_RETREAT,
    TIDIED_UP,
    STATS_INVERTED,
    HEAL_BELL,
    /** With the type it has besides its own */
    TYPE_ADDED,
    /** With the ability it has now, which a move has given it */
    ABILITY_CHANGED,
    ABILITIES_SWAPPED,
    ELECTRIFIED,
    /** Foresight and Odor Sleuth, and Miracle Eye */
    IDENTIFIED,
    EYED,
    GRUDGE_READY,
    /** With the move left without PP */
    GRUDGED,
    NIGHTMARE_STARTED,
    OCTOLOCKED,
    /** At the end of each turn, before it loses its defenses */
    OCTOLOCK_SQUEEZES,
    POWDERED,
    POWDER_EXPLODED,
    TARRED,
    LIFTED,
    LIFT_ENDED,
    TORMENTED,
    /** Of who swaps what is on the two sides */
    COURTS_CHANGED,
    HAPPY_HOUR,
    CELEBRATED,
    /** With the move it is told to use again */
    INSTRUCTED,
    /** Air around it, for Teravolt and for Turboblaze */
    BURSTING_AURA,
    BLAZING_AURA,
    /** Truant makes it lose its turn */
    LOAFING,
    SLOW_START,
    SLOW_START_ENDED,
}

@Serializable
enum class DamageSource {
    MOVE,
    CONFUSION,
    BURN,
    POISON,
    RECOIL,
    SELF_DESTRUCT,
    CRASH,
    TRAP,
    ABILITY,
    SANDSTORM,
    HAIL,
    SPIKES,
    STEALTH_ROCK,
    LEECH_SEED,
    CURSE,
    SALT_CURE,
    /** What it gives up for a Curse or a Belly Drum */
    SACRIFICE,
    DESTINY_BOND,
    PERISH_SONG,
    /** The item of who it has hit */
    ITEM,
    /** What it holds itself */
    OWN_ITEM,
    /** The thorns of who it has touched */
    SPIKY_SHIELD,
    NIGHTMARE,
    /** What it gives to the one in front, or to who shares its pain with it */
    PAIN_SPLIT,
    /** The powder it was covered in goes off */
    POWDER,
}

/** What may happen to an item besides going off, by who it is told of: who holds it until then, or who does from then on */
@Serializable
enum class ItemFate {
    /** Its holder is left without it: knocked off, burnt, melted, thrown or given up for a Natural Gift */
    REMOVED,
    BURNED,
    CORRODED,
    THROWN,
    OFFERED,

    /** The other side gets to see it */
    REVEALED,

    /** The berry of the other side, eaten on the spot */
    EATEN,

    /** It holds it now, from the other side */
    STOLEN,
    SWAPPED,
    GIVEN,

    /** It holds it now, after it had been used up */
    RECYCLED,
    HARVESTED,
    PICKED_UP,
}

/** Only told for the heals no other event explains */
@Serializable
enum class HealSource { GRASSY_TERRAIN, LEECH_SEED, AQUA_RING, INGRAIN }

/** What happened in a turn, in the order the screen has to play it. [side] is who it happens to. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
sealed interface BattleEvent {
    @Serializable
    @SerialName("message")
    data class Message(
        val key: MessageKey,
        val side: SideId,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val move: String? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val ability: String? = null,
        /** The PP lost or the turns left */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val amount: Int? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val pokemonType: String? = null,
    ) : BattleEvent

    /** The ability of the Pokémon of [side] goes off; what it does comes in the events that follow */
    @Serializable
    @SerialName("ability")
    data class Ability(val side: SideId, val pokemonId: Int, val ability: String) : BattleEvent

    /** The same of the item held by the Pokémon of [side], which has it no more when it is [spent] */
    @Serializable
    @SerialName("item")
    data class Item(val side: SideId, val pokemonId: Int, val item: String, val spent: Boolean) : BattleEvent

    /** Something else happens to an [item], of the Pokémon of [side]; [emptied] is who has none now because of it */
    @Serializable
    @SerialName("itemMoved")
    data class ItemMoved(
        val side: SideId,
        val pokemonId: Int,
        val item: String,
        val fate: ItemFate,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val emptied: SideId? = null,
    ) : BattleEvent

    /** The moves of [moveType] of [side] are stronger from now on */
    @Serializable
    @SerialName("boost")
    data class Boost(val side: SideId, val moveType: String) : BattleEvent

    @Serializable
    @SerialName("move")
    data class MoveUsed(
        val side: SideId,
        val move: String,
        /** Another move, such as Metronome, has made it use this one, which costs no PP */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val called: Boolean = false,
    ) : BattleEvent

    @Serializable
    @SerialName("damage")
    data class Damage(
        val side: SideId,
        val amount: Int,
        val hp: Int,
        val source: DamageSource,
        /** The same as the other side is told of it, when an Illusion hides whose they are */
        @Transient val seen: SeenChange? = null,
    ) : BattleEvent

    @Serializable
    @SerialName("heal")
    data class Heal(
        val side: SideId,
        val amount: Int,
        val hp: Int,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val source: HealSource? = null,
        /** As in [Damage] */
        @Transient val seen: SeenChange? = null,
    ) : BattleEvent

    /** [turns] are those left, none for the extreme weathers nor when it ends */
    @Serializable
    @SerialName("weather")
    data class WeatherChanged(
        val phase: FieldPhase,
        val id: Weather,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val turns: Int? = null,
        /** As in [WeatherState], which is never told */
        @Transient val extendedBy: SideId? = null,
    ) : BattleEvent

    @Serializable
    @SerialName("terrain")
    data class TerrainChanged(
        val phase: FieldPhase,
        val id: Terrain,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val turns: Int? = null,
        /** As in [TerrainState], which is never told */
        @Transient val extendedBy: SideId? = null,
    ) : BattleEvent

    /** Something happens to a barrier of [side] */
    @Serializable
    @SerialName("barrier")
    data class BarrierChanged(val side: SideId, val id: Barrier, val phase: BarrierPhase) : BattleEvent

    /** Something happens to a hazard on [side]; [layers] are those it has, once set */
    @Serializable
    @SerialName("hazard")
    data class HazardChanged(
        val side: SideId,
        val id: Hazard,
        val phase: HazardPhase,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val layers: Int? = null,
    ) : BattleEvent

    @Serializable
    @SerialName("room")
    data class RoomChanged(val id: Room, val phase: FieldPhase) : BattleEvent

    /** The attack of [side] missed */
    @Serializable
    @SerialName("miss")
    data class Missed(val side: SideId) : BattleEvent

    @Serializable
    @SerialName("critical")
    data class Critical(val side: SideId) : BattleEvent

    /** Only told when it is not 1 */
    @Serializable
    @SerialName("effectiveness")
    data class Effectiveness(val side: SideId, val multiplier: Double) : BattleEvent

    @Serializable
    @SerialName("statusApplied")
    data class StatusApplied(
        val side: SideId,
        val status: Status,
        /** What it stepped on as it came out */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val hazard: Hazard? = null,
        /** The sleep a Yawn has brought */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val yawned: Boolean = false,
    ) : BattleEvent

    /** A status showing itself again, to play its animation */
    @Serializable
    @SerialName("statusActive")
    data class StatusActive(val side: SideId, val status: Status) : BattleEvent

    @Serializable
    @SerialName("statusCured")
    data class StatusCured(val side: SideId, val status: Status) : BattleEvent

    /** [change] is what really moved: 0 when the stat was already at its limit */
    @Serializable
    @SerialName("statChange")
    data class StatChanged(val side: SideId, val stat: Stat, val change: Int, val stage: Int) : BattleEvent

    /** All the stages of [side] are now these, copied or swapped; those at 0 are left out */
    @Serializable
    @SerialName("stages")
    data class StagesSet(val side: SideId, val stages: Map<Stat, Int>) : BattleEvent

    @Serializable
    @SerialName("fainted")
    data class Fainted(
        val side: SideId,
        /** The move of its own that knocked it out */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val cause: String? = null,
    ) : BattleEvent

    /** [side] now looks and fights like a Pokémon of [pokemonId] */
    @Serializable
    @SerialName("transform")
    data class Transformed(
        val side: SideId,
        val pokemonId: Int,
        val shiny: Boolean,
        /** That of the form the other one was in, if it was in any */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
    ) : BattleEvent

    /** [side] is now in another [form], which looks like [sprite], or in its own one when there is none */
    @Serializable
    @SerialName("form")
    data class FormChanged(
        val side: SideId,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val form: String? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
        val types: List<String>,
        /** What has changed it, when it has not been announced */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val ability: String? = null,
    ) : BattleEvent

    /** The one of [side] was in disguise, and really is the member of its team at [index] */
    @Serializable
    @SerialName("unmasked")
    data class Unmasked(
        val side: SideId,
        val index: Int,
        val pokemonId: Int,
        val shiny: Boolean,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val nickname: String? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val gender: String? = null,
        val types: List<String>,
        val hp: Int,
        val maxHp: Int,
    ) : BattleEvent

    @Serializable
    @SerialName("switch")
    data class Switched(
        val side: SideId,
        val from: Int,
        val to: Int,
        /** What Baton Pass has left it, if anything */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val stages: Map<Stat, Int>? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val confused: Boolean = false,
        /** It comes out behind the Substitute of the one it replaces */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val substitute: Boolean = false,
        /** How it is as it comes out, only told of the rival: it may not be who the player thinks */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val hp: Int? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val maxHp: Int? = null,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val status: Status? = null,
        /** That of the form it comes out in, if it is not its own */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
        /** Who its Illusion makes it look like, only told of the player */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val disguise: Disguise? = null,
    ) : BattleEvent {
        /** What the other side is told of it. It is not a part of what happened, so it does not make two of them different */
        @Transient
        var arrival: SeenArrival? = null
    }

    /** Something happens to the Substitute in front of the Pokémon of [side] */
    @Serializable
    @SerialName("substitute")
    data class SubstituteChanged(val side: SideId, val phase: SubstitutePhase) : BattleEvent

    /** The member of [side] at [index], who had fainted, has [hp] again */
    @Serializable
    @SerialName("revived")
    data class Revived(
        val side: SideId,
        val index: Int,
        val hp: Int,
        /** As in [Damage] */
        @Transient val seen: SeenPlace? = null,
    ) : BattleEvent

    /** [experience] is what it has inside [level] afterwards. [side] is only told when it is the rival. */
    @Serializable
    @SerialName("experience")
    data class Experience(
        val index: Int,
        val amount: Int,
        val level: Int,
        val experience: Int,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val side: SideId = SideId.PLAYER,
    ) : BattleEvent

    @Serializable
    @SerialName("levelUp")
    data class LevelUp(
        val index: Int,
        val level: Int,
        val before: StatBlock,
        val after: StatBlock,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val side: SideId = SideId.PLAYER,
    ) : BattleEvent

    @Serializable
    @SerialName("evolution")
    data class Evolved(
        val index: Int,
        val from: Int,
        val to: Int,
        val before: StatBlock,
        val after: StatBlock,
        @EncodeDefault(EncodeDefault.Mode.NEVER) val side: SideId = SideId.PLAYER,
        /** The species it left behind, already in the Boxes of its owner. Only known once the battle is saved */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val shed: Int? = null,
    ) : BattleEvent

    /** The player has thrown a [ball] at the wild Pokémon, which shook [shakes] times */
    @Serializable
    @SerialName("ball")
    data class BallThrown(
        val ball: String,
        val shakes: Int,
        val caught: Boolean,
        /** It broke free and the ball is back, with Return Ball */
        @EncodeDefault(EncodeDefault.Mode.NEVER) val returned: Boolean = false,
    ) : BattleEvent

    @Serializable
    @SerialName("rewards")
    data class Rewards(val reputation: Int, val money: Int) : BattleEvent

    @Serializable
    @SerialName("end")
    data class Ended(val outcome: Outcome) : BattleEvent
}
