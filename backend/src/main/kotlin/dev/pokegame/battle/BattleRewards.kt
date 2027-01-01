package dev.pokegame.battle

import dev.pokegame.gyms.GymReward
import dev.pokegame.items.GlobalItem
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.Pokedex
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * The official formula for the experience a Pokémon of [level] gets for beating one of [beatenLevel]
 * whose species gives [baseExperience]. Nobody who fought shares it; the part of the Exp. Share is in [multipliers].
 * With [early], what is gained below its level is multiplied: what goes past it counts once.
 */
fun experienceFor(
    baseExperience: Int,
    beatenLevel: Int,
    level: Int,
    multipliers: ExperienceMultipliers = ExperienceMultipliers(),
    early: EarlyGrowth? = null,
): Int {
    val ratio = (2.0 * beatenLevel + 10) / (beatenLevel + level + 10)
    val gained = (baseExperience * beatenLevel / 5.0 * ratio.pow(2.5) + 1) * multipliers.total
    return (early?.of(gained) ?: gained).roundToInt()
}

/** The experience counts [multiplier] times until the [missing] one to reach the level it ends at is gained */
data class EarlyGrowth(val multiplier: Int, val missing: Int) {
    fun of(gained: Double): Double = when {
        missing <= 0 -> gained
        gained * multiplier <= missing -> gained * multiplier
        else -> gained + missing - missing.toDouble() / multiplier
    }
}

/**
 * What a Pokémon of that species, at [level] with [experience] in it, gets for [beaten], with the [upgrades] of its
 * side: the one place, for those of the team and those of the Camp.
 */
internal fun experienceGained(
    pokemonId: Int,
    level: Int,
    experience: Int,
    beaten: Defeated,
    multipliers: ExperienceMultipliers,
    upgrades: ExperienceUpgrades,
): Int {
    val early = upgrades.earlyUntilLevel.takeIf { upgrades.earlyMultiplier > 1 && level < it }?.let {
        val totals = Pokedex.experienceTotals(pokemonId)
        EarlyGrowth(upgrades.earlyMultiplier, totals[it - 1] - totals[level - 1] - experience)
    }
    return experienceFor(Pokedex.species(beaten.pokemonId).baseExperience, beaten.level, level, multipliers, early)
}

/** The stats of [this] worked out again, keeping the damage it had taken */
private fun Combatant.restated(): Combatant {
    val own = Pokedex.stats(pokemon.pokemonId, pokemon.level, pokemon.nature, pokemon.points)
    val left = if (fainted) 0 else hp + own.hp - stats.hp
    // While transformed it keeps the copied stats, and only its HP grows; so it does with those a move has altered
    val fighting = stats.copy(hp = own.hp)
    return when {
        transformed != null -> copy(stats = fighting, hp = left, transformed = transformed.copy(stats = own))
        // What a form has of its own grows too, unless something has altered it
        formless != null -> copy(
            stats = form?.baseStats?.takeIf { naturalStats == null }
                ?.let { Pokedex.stats(it, pokemon.level, pokemon.nature, pokemon.points).copy(hp = own.hp) } ?: fighting,
            hp = left,
            formless = own,
            naturalStats = naturalStats?.copy(hp = own.hp),
        )
        naturalStats != null -> copy(stats = fighting, hp = left, naturalStats = own)
        else -> copy(stats = own, hp = left)
    }
}

/** The ability of [ability] in [from] once it is a [to]: the same one, or else the one in its slot */
internal fun evolvedAbility(ability: String, from: Int, to: Int): String {
    val after = Pokedex.species(to).abilities
    if (after.any { it.id == ability }) return ability
    val before = Pokedex.species(from).abilities
    val hidden = before.any { it.id == ability && it.hidden }
    val index = before.filter { !it.hidden }.indexOfFirst { it.id == ability }
    val slots = after.filter { it.hidden == hidden }
    return (slots.getOrNull(index) ?: slots.firstOrNull() ?: after.first()).id
}

/**
 * Gives experience for the Pokémon in front of the other side, which has just fainted or been caught, to those of
 * [side] that fought it and can still fight: the one out first, then the rest in the order of the team. Each gets
 * all of it, worked out with its own level. With the Exp. Share the others get their part of it too.
 */
internal fun BattleTurn.awardExperience(side: SideId) {
    val team = state.team(side)
    val active = team.active
    val fallen = active(side.other).pokemon
    val defeated = state.defeated[side].orEmpty() + Defeated(fallen.pokemonId, fallen.level)
    state = state.copy(defeated = state.defeated + (side to defeated))
    val fought = state.opponentsOf(side) + active
    val benched = if (state.rules.has(side, GlobalItem.EXP_SHARE)) team.members.indices.toSet() else fought
    for (index in listOf(active) + (benched - active).sorted()) gainExperience(side, index, index in fought)
}

/** One that fights at a lower level gets that of its own, where it goes up while the one it fights at stays */
private fun BattleTurn.gainExperience(side: SideId, index: Int, fought: Boolean) {
    val team = state.team(side)
    val member = team.members[index]
    val pokemon = member.pokemon
    val before = member.progress
    if (member.fainted || before.level >= MAX_LEVEL) {
        return
    }
    val beaten = active(side.other).pokemon
    val amount = experienceGained(
        pokemon.pokemonId,
        before.level,
        before.experience,
        Defeated(beaten.pokemonId, beaten.level),
        state.rules.experienceOf(side, fought),
        state.rules.upgradesOf(side),
    )
    val (level, experience) = Pokedex.levelAfter(pokemon.pokemonId, before.level, before.experience, amount)
    val grown = member.at(level, experience, state.rules.levelCap).restated()
    setTeam(side, team.copy(members = team.members.mapIndexed { i, other -> if (i == index) grown else other }))
    emit(BattleEvent.Experience(index, amount, level, experience, side))
    if (level > before.level) {
        val levelledUp = state.levelledUp(side) + index
        state = if (side == SideId.PLAYER) {
            state.copy(levelledUp = levelledUp)
        } else {
            state.copy(rivalLevelledUp = levelledUp)
        }
        emit(BattleEvent.LevelUp(index, level, member.realStats, grown.realStats, side))
    }
}

/**
 * Those of [side] that went up a level and have reached the one of their evolution, one step per battle.
 * Who has several, as Tyrogue or Eevee, gets any of them: what tells them apart in the official games, like
 * the time of the day, is not in this one.
 */
internal fun BattleTurn.evolve(side: SideId) {
    for (index in state.levelledUp(side).sorted()) {
        val team = state.team(side)
        val member = team.members[index]
        // Without the stone it will do it the next time it goes up a level
        if (member.heldItem == EVERSTONE) continue
        val from = member.pokemon.pokemonId
        val options = Pokedex.evolutionsAt(from, member.progress.level)
        if (options.isEmpty()) continue
        val to = options.singleOrNull() ?: options.random(random)
        val ability = evolvedAbility(member.pokemon.ability, from, to.id)
        val evolved = member.copy(pokemon = member.pokemon.copy(pokemonId = to.id, ability = ability), forms = BattleForms.of(to.id)).restated()
        val members = team.members.mapIndexed { i, other -> if (i == index) evolved else other }
        setTeam(side, team.copy(members = members))
        emit(BattleEvent.Evolved(index, from, to.id, member.realStats, evolved.realStats, side))
    }
}

/**
 * Fighting a wild Pokémon that can be caught pays no money, not even what a move finds: only its capture
 * does, apart from this.
 * Reputation, ceil((8 + 0.15 · N) · D), and money, ceil((B + 0.5 · N) · D), with N the average level
 * of the rival. The extra of the streak goes on the money of the trainer, before it is rounded up, but not on the
 * Pay Days. An Amulet Coin doubles the money, with that extra and the Pay Days, and so does a Happy Hour. Worked out with whole numbers, so nothing is rounded up by the errors of decimals.
 */
fun rewards(state: BattleState): BattleEvent.Rewards {
    val levels = state.rival.members.sumOf { it.pokemon.level }
    val count = state.rival.members.size
    fun ceil(value: Int, divisor: Int) = (value + divisor - 1) / divisor
    val reputation = reputationBase(state).let { (points, divisor) -> ceil(points, divisor) }
    val money = state.rules.trainer?.let {
        val exact = (2 * it.money * count + levels) * state.rules.difficulty.money
        ceil(exact * (100 + state.rules.moneyBonus), 200 * count * 100)
    }
    if (state.rules.catching != null) return BattleEvent.Rewards(reputation, 0)
    return BattleEvent.Rewards(reputation, state.paid(money ?: 0))
}

/** The reputation of [rewards] before it is rounded up, as a fraction: it is multiplied first */
fun reputationBase(state: BattleState): Pair<Int, Int> {
    val levels = state.rival.members.sumOf { it.pokemon.level }
    val count = state.rival.members.size
    return (800 * count + 15 * levels) * state.rules.opponent.reputation to 1000 * count
}

/** That [money] with the Pay Days, and what doubles both */
private fun BattleState.paid(money: Int) =
    (money + coins) * (if (prizeDoubled || rules.has(SideId.PLAYER, GlobalItem.AMULET_COIN)) 2 else 1) *
        (if (happyHour) 2 else 1)

/** What beating a gym leader, or a rival of the league, pays by its own table, in the place of the formula of [rewards] */
fun leaderRewards(state: BattleState, reward: GymReward): BattleEvent.Rewards =
    BattleEvent.Rewards(reward.reputation, state.paid(reward.money))
