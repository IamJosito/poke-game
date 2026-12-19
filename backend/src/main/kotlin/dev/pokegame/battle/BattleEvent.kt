package dev.pokegame.battle

import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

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
}

@Serializable
enum class DamageSource { MOVE, CONFUSION, BURN, POISON, RECOIL, SELF_DESTRUCT, CRASH, TRAP }

/** What happened in a turn, in the order the screen has to play it. [side] is who it happens to. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
sealed interface BattleEvent {
    @Serializable
    @SerialName("message")
    data class Message(val key: MessageKey, val side: SideId) : BattleEvent

    @Serializable
    @SerialName("move")
    data class MoveUsed(val side: SideId, val move: String) : BattleEvent

    @Serializable
    @SerialName("damage")
    data class Damage(val side: SideId, val amount: Int, val hp: Int, val source: DamageSource) : BattleEvent

    @Serializable
    @SerialName("heal")
    data class Heal(val side: SideId, val amount: Int, val hp: Int) : BattleEvent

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
    data class StatusApplied(val side: SideId, val status: Status) : BattleEvent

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
    data class Transformed(val side: SideId, val pokemonId: Int, val shiny: Boolean) : BattleEvent

    @Serializable
    @SerialName("switch")
    data class Switched(val side: SideId, val from: Int, val to: Int) : BattleEvent

    /** [experience] is what it has inside [level] afterwards */
    @Serializable
    @SerialName("experience")
    data class Experience(val index: Int, val amount: Int, val level: Int, val experience: Int) : BattleEvent

    @Serializable
    @SerialName("levelUp")
    data class LevelUp(val index: Int, val level: Int, val before: StatBlock, val after: StatBlock) : BattleEvent

    @Serializable
    @SerialName("evolution")
    data class Evolved(val index: Int, val from: Int, val to: Int, val before: StatBlock, val after: StatBlock) :
        BattleEvent

    @Serializable
    @SerialName("rewards")
    data class Rewards(val reputation: Int, val money: Int) : BattleEvent

    @Serializable
    @SerialName("end")
    data class Ended(val outcome: Outcome) : BattleEvent
}
