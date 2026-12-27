package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Revived
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.battle.BattleEvent.Unmasked
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

internal const val ILLUSION = "illusion"

/** The HP of a Pokémon as the other side is told of them */
data class SeenHp(val hp: Int, val maxHp: Int)

/** The member of its team one looks like with its Illusion, which only its own side knows is not that one */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
data class Disguise(
    val pokemonId: Int,
    val shiny: Boolean,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val nickname: String? = null,
    @EncodeDefault(EncodeDefault.Mode.NEVER) val gender: String? = null,
    /** That of its form, if it is in any */
    @EncodeDefault(EncodeDefault.Mode.NEVER) val sprite: String? = null,
)

/**
 * How the other side sees who has just come out: [from] and [to] are their places as it knows them. Its
 * [disguise], if it has one, is told to its own side
 */
data class SeenArrival(val from: Int, val to: Int, val hp: SeenHp, val status: Status?, val disguise: Disguise?)

/** What the Illusion of [holder] makes it look like, if it does */
internal fun Team.disguiseOf(holder: Combatant): Disguise? = holder.guise?.let(members::get)?.let {
    Disguise(it.pokemon.pokemonId, it.pokemon.shiny, it.pokemon.nickname, it.pokemon.gender, it.form?.sprite)
}

/** [hp] out of [max] as they are out of [other]; it is never 0 nor full unless it really is */
private fun scaled(hp: Int, max: Int, other: Int): Int = when {
    hp <= 0 -> 0
    hp >= max -> other
    else -> (hp * other / max).coerceIn(1, maxOf(other - 1, 1))
}

/**
 * This one as it looks when it is taken for [other]: the same battle, with the name, the species and the
 * stats of that one, but with its own level
 */
internal fun Combatant.lookingLike(other: Combatant): Combatant {
    val look = other.pokemon.copy(level = pokemon.level, experience = 0)
    val stats = Pokedex.stats(look.pokemonId, look.level, look.nature, look.points)
    return copy(
        pokemon = look,
        stats = stats,
        hp = scaled(hp, this.stats.hp, stats.hp),
        // What it has been seen using is all that is known not to be of that one
        moves = other.moves + moves.filter { it.id in usedMoves && other.moves.none { known -> known.id == it.id } },
        seenAbilities = other.seenAbilities,
        forms = other.forms,
        form = other.form,
        formless = null,
        naturalStats = null,
        guise = null,
    )
}

/** The place where the other side sees each member: that of who is disguised and that of who it looks like are swapped */
internal fun Team.seenIndex(index: Int): Int {
    val disguised = members.indexOfFirst { it.guise != null }
    val guise = members.getOrNull(disguised)?.guise ?: return index
    return when (index) {
        disguised -> guise
        guise -> disguised
        else -> index
    }
}

/** The team as the other side sees it, with nothing that gives an Illusion away */
internal fun Team.seen(): Team {
    val disguised = members.indexOfFirst { it.guise != null }
    val guise = members.getOrNull(disguised)?.guise ?: return this
    val (one, other) = members[disguised] to members[guise]
    val shown = members.toMutableList()
    shown[guise] = one.lookingLike(other)
    shown[disguised] = other.lookingLike(one)
    return Team(shown, seenIndex(active))
}

/** The HP of the active Pokémon of [side] as they are now, or with [hp] left, as the other side is told */
internal fun BattleTurn.seenHp(side: SideId, hp: Int = active(side).hp): SeenHp {
    val team = state.team(side)
    val holder = team.current
    val like = holder.guise?.let { holder.lookingLike(team.members[it]) } ?: return SeenHp(hp, holder.stats.hp)
    return SeenHp(scaled(hp, holder.stats.hp, like.stats.hp), like.stats.hp)
}

/** The species the active Pokémon of [side] is taken for, which is the one anything it does is told of */
internal fun BattleTurn.seenSpecies(side: SideId): Int {
    val team = state.team(side)
    return (team.current.guise?.let(team.members::get) ?: team.current).pokemon.pokemonId
}

/** What only the side of the disguised one knows of what [amount] HP have meant to it; null when there is nothing to hide */
internal fun BattleTurn.seenChange(side: SideId, before: Int): SeenChange? {
    if (active(side).guise == null) return null
    val now = seenHp(side).hp
    return SeenChange(kotlin.math.abs(seenHp(side, before).hp - now), now)
}

/** Where a member of a team is, and the HP it has, as the other side is told of them */
data class SeenPlace(val index: Int, val hp: Int)

/** How much the HP have moved and the ones left, as the other side is told of them */
data class SeenChange(val amount: Int, val hp: Int)

/**
 * As the one of [side] comes out, its Illusion makes it look like the last one of its team still standing,
 * unless it is itself. What was still hidden of the others is no longer so once it could be told
 */
internal fun BattleTurn.disguise(side: SideId) {
    val team = state.team(side)
    val holder = team.current
    val foe = active(side.other)
    val gassed = !foe.fainted && foe.ability == "neutralizing-gas" && !holder.shieldedAbility
    val last = team.members.indexOfLast { !it.fainted }
    val guise = last.takeIf { holder.ability == ILLUSION && !gassed && it > team.active }
    val members = team.members.mapIndexed { index, member ->
        when {
            index == team.active -> member.copy(guise = guise)
            guise != null || member.guise == team.active -> member.copy(guise = null)
            else -> member
        }
    }
    setTeam(side, team.copy(members = members))
}

/** The Illusion of [side] is over, and everybody sees who it is */
internal fun BattleTurn.unmask(side: SideId) {
    if (active(side).guise == null) return
    learn(side, ILLUSION)
    update(side) { it.copy(guise = null, volatiles = it.volatiles - Volatile.SUSPECTED) }
    val holder = active(side)
    val pokemon = holder.pokemon
    emit(
        Unmasked(
            side,
            state.team(side).active,
            pokemon.pokemonId,
            pokemon.shiny,
            pokemon.nickname,
            pokemon.gender,
            holder.types,
            holder.hp,
            holder.stats.hp,
        ),
    )
}

/** The battle as the rival believes it is: it takes who is disguised for who it looks like, until something gives it away */
internal fun BattleState.fooled(): BattleState {
    val foe = player.current
    val guise = foe.guise?.takeIf { Volatile.SUSPECTED !in foe.volatiles } ?: return this
    return copy(player = player.with(foe.lookingLike(player.members[guise])))
}

/** What happened as the player is told of it: of the rival, nothing that gives an Illusion away */
internal fun List<BattleEvent>.withIllusions(): List<BattleEvent> = map { event ->
    when {
        event is Damage && event.side == SideId.RIVAL ->
            event.seen?.let { event.copy(amount = it.amount, hp = it.hp, seen = null) } ?: event
        event is Heal && event.side == SideId.RIVAL ->
            event.seen?.let { event.copy(amount = it.amount, hp = it.hp, seen = null) } ?: event
        event is Revived && event.side == SideId.RIVAL ->
            event.seen?.let { event.copy(index = it.index, hp = it.hp, seen = null) } ?: event
        event is Switched -> event.arrival?.let {
            if (event.side == SideId.PLAYER) {
                event.copy(disguise = it.disguise)
            } else {
                event.copy(
                    from = it.from,
                    to = it.to,
                    hp = it.hp.hp,
                    maxHp = it.hp.maxHp,
                    status = it.status,
                    sprite = if (it.disguise == null) event.sprite else it.disguise.sprite,
                )
            }
        } ?: event
        else -> event
    }
}
