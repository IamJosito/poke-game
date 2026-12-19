package dev.pokegame.battle

import kotlin.random.Random

/** A turn being played: the state as it goes and what has happened so far */
internal class BattleTurn(var state: BattleState, val random: Random) {
    val events = mutableListOf<BattleEvent>()

    /** Sides whose active Pokémon flinched before moving */
    val flinched = mutableSetOf<SideId>()

    /** Sides whose active Pokémon has already been told to have fainted */
    val fallen = mutableSetOf<SideId>()

    val ended: Boolean get() = state.phase == Phase.ENDED

    fun active(side: SideId): Combatant = state.team(side).current

    fun setTeam(side: SideId, team: Team) {
        state = if (side == SideId.PLAYER) state.copy(player = team) else state.copy(rival = team)
    }

    fun update(side: SideId, change: (Combatant) -> Combatant) {
        setTeam(side, state.team(side).with(change(active(side))))
    }

    fun emit(event: BattleEvent) {
        events += event
    }

    fun message(key: MessageKey, side: SideId) = emit(BattleEvent.Message(key, side))

    /** True [percent] times out of 100 */
    fun chance(percent: Int): Boolean = random.nextInt(100) < percent

    /** Takes up to [amount] HP and returns what was really taken */
    fun hurt(side: SideId, amount: Int, source: DamageSource): Int {
        val taken = amount.coerceIn(0, active(side).hp)
        if (taken > 0) {
            update(side) { it.copy(hp = it.hp - taken) }
            emit(BattleEvent.Damage(side, taken, active(side).hp, source))
        }
        return taken
    }

    /** False when there was nothing to heal */
    fun heal(side: SideId, amount: Int): Boolean {
        val target = active(side)
        val healed = minOf(amount, target.stats.hp - target.hp)
        if (target.fainted || healed <= 0) {
            return false
        }
        update(side) { it.copy(hp = it.hp + healed) }
        emit(BattleEvent.Heal(side, healed, active(side).hp))
        return true
    }

    fun switchTo(side: SideId, index: Int) {
        val team = state.team(side)
        setTeam(side, team.with(team.current.recalled()).copy(active = index))
        flinched -= side
        fallen -= side
        emit(BattleEvent.Switched(side, team.active, index))
    }
}
