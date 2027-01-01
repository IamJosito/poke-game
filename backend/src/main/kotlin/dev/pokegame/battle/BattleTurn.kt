package dev.pokegame.battle

import kotlin.random.Random

/** What hurts that Magic Guard does not stop */
private val DIRECT = setOf(DamageSource.MOVE, DamageSource.CONFUSION, DamageSource.SELF_DESTRUCT)

/** A turn being played: the state as it goes and what has happened so far */
internal class BattleTurn(var state: BattleState, val random: Random) {
    val events = mutableListOf<BattleEvent>()

    /** Sides whose active Pokémon flinched before moving */
    val flinched = mutableSetOf<SideId>()

    /** Sides whose active Pokémon has already been told to have fainted */
    val fallen = SideId.entries.filter { state.team(it).current.fainted }.toMutableSet()

    /** What each side does in this turn */
    var actions: Map<SideId, Action> = emptyMap()

    /** Sides that have used a move, lost HP, been hit by a move or been sent out by force in this turn */
    val moved = mutableSetOf<SideId>()
    val damaged = mutableSetOf<SideId>()
    val hit = mutableSetOf<SideId>()
    val dragged = mutableSetOf<SideId>()

    /** The last hit of a move each side has taken in this turn */
    val struck = mutableMapOf<SideId, Struck>()

    /** Sides that have already done what they were going to do in this turn */
    val done = mutableSetOf<SideId>()

    /** What each side does to get through this turn, and how many in a row it had done it before */
    val guards = mutableMapOf<SideId, Guard>()
    val guardStreaks = mutableMapOf<SideId, Int>()

    /** Sides whose move was stopped by a guard, which is not failing, and those told to have endured */
    val stoppedByGuard = mutableSetOf<SideId>()
    val braced = mutableSetOf<SideId>()

    /** Sides that give back what is used on them, and those waiting to steal a move */
    val coated = mutableSetOf<SideId>()
    val snatching = mutableSetOf<SideId>()

    /** Who goes back as soon as what it is doing is over */
    var departing: Departure? = null

    /** The side told to repeat a move with Instruct as soon as the other one is done, and the move */
    var instructed: Pair<SideId, String>? = null

    /** Sides that have sent somebody out in this turn, and those that had a Destiny Bond as they moved */
    val arrived = mutableSetOf<SideId>()
    val bonds = mutableSetOf<SideId>()

    /** Sides whose active Pokémon was knocked out by a hit */
    val knockedOut = mutableSetOf<SideId>()

    /** Who has an Eject Button gone off, and who has been shown a Red Card, until the move is over */
    var ejected: SideId? = null
    var expelled: SideId? = null

    /** Sides with an Eject Pack whose stats have fallen, and what those with a Mirror Herb are to copy */
    val shaken = mutableSetOf<SideId>()
    val copying = mutableMapOf<SideId, Map<Stat, Int>>()

    /** Who is using a Fling, until what it holds leaves its hands */
    var flinging: SideId? = null

    /** Who is using a Pursuit on somebody that is leaving */
    var chasing: SideId? = null

    /** The move that made the user of a side faint */
    val causes = mutableMapOf<SideId, String>()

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

    /** The faster side first, or the slower one in a Trick Room, and at random when they are as fast */
    fun bySpeed(): List<SideId> {
        val player = speedOf(SideId.PLAYER)
        val rival = speedOf(SideId.RIVAL)
        val playerFirst = if (player == rival) random.nextInt(2) == 0 else (player > rival) != state.reversed
        return if (playerFirst) listOf(SideId.PLAYER, SideId.RIVAL) else listOf(SideId.RIVAL, SideId.PLAYER)
    }

    private fun speedOf(side: SideId): Int = state.speedOf(side)

    /** True [percent] times out of 100 */
    fun chance(percent: Int): Boolean = random.nextInt(100) < percent

    /** Takes up to [amount] HP and returns what was really taken; Magic Guard stops what is not [direct] */
    fun hurt(side: SideId, amount: Int, source: DamageSource, direct: Boolean = false): Int {
        if (!direct && source !in DIRECT && active(side).ability == "magic-guard") {
            learn(side)
            return 0
        }
        val taken = amount.coerceIn(0, maxOf(active(side).hp - floorOf(side, source), 0))
        if (taken > 0) {
            val byMove = source == DamageSource.MOVE
            val before = active(side).hp
            update(side) {
                it.copy(
                    hp = it.hp - taken,
                    timesHit = if (byMove) it.timesHit + 1 else it.timesHit,
                    bide = if (byMove && it.lock?.kind == LockKind.BIDE) it.bide + taken else it.bide,
                )
            }
            damaged += side
            if (byMove) hit += side
            if (byMove && active(side).fainted) knockedOut += side
            emit(BattleEvent.Damage(side, taken, active(side).hp, source, seenChange(side, before)))
        }
        return taken
    }

    /** The HP the one out for [side] keeps of what [source] takes: none of what it does to itself is held back */
    private fun floorOf(side: SideId, source: DamageSource): Int {
        if (side != SideId.RIVAL) return 0
        val target = active(side)
        val own = when (source) {
            DamageSource.RECOIL, DamageSource.SELF_DESTRUCT, DamageSource.CRASH, DamageSource.SACRIFICE -> true
            // What it brought itself, not what it has been handed
            DamageSource.OWN_ITEM -> target.itemOwner == null
            DamageSource.PERISH_SONG -> Volatile.SINGER in target.volatiles
            else -> false
        }
        return if (own) 0 else state.rivalFloor
    }

    /** Lets go a trapped or infatuated Pokémon, without telling unless it falls from the air */
    fun free(side: SideId) {
        letFall(side)
        update(side) { it.copy(trapTurns = 0, infatuated = false, held = false) }
    }

    /** False when there was nothing to heal */
    fun heal(side: SideId, amount: Int, source: HealSource? = null): Boolean {
        val target = active(side)
        val healed = minOf(amount, target.stats.hp - target.hp)
        if (target.fainted || healed <= 0 || target.healBlock > 0) {
            return false
        }
        update(side) { it.copy(hp = it.hp + healed) }
        emit(BattleEvent.Heal(side, healed, active(side).hp, source, seenChange(side, target.hp)))
        return true
    }

    /** Notes down that the two in front have fought each other, unless one of them cannot fight */
    fun faceOff() {
        if (state.player.current.fainted || state.rival.current.fainted) return
        state = state.copy(faced = state.faced + Matchup(state.player.active, state.rival.active))
    }

    fun switchTo(side: SideId, index: Int, told: MessageKey? = null) {
        // Also the two that were out, which a battle saved before this was kept does not have
        faceOff()
        swap(side, index)
        faceOff()
        told?.let { message(it, side) }
        sentOut(side)
    }

    /** Both sides at once, so their entry abilities wait for the two to be out and go by speed */
    fun switchBoth(choices: Map<SideId, Int>) {
        faceOff()
        bySpeed().forEach { swap(it, choices.getValue(it)) }
        // Only once both are out, as the one of a side never meets the one the other is taking back
        faceOff()
        bySpeed().forEach {
            grantWish(it)
            grantMoon(it)
            stepOnHazards(it)
        }
        enterAll()
        if (state.reversed) bySpeed().forEach(::enterRoom)
    }

    private fun swap(side: SideId, index: Int) {
        leaving(side)
        val team = state.team(side)
        val seenFrom = team.seenIndex(team.active)
        setTeam(side, team.with(team.current.recalled()).copy(active = index))
        disguise(side)
        flinched -= side
        fallen -= side
        moved -= side
        damaged -= side
        hit -= side
        struck -= side
        causes -= side
        knockedOut -= side
        bonds -= side
        shaken -= side
        copying -= side
        coated -= side
        snatching -= side
        arrived += side
        if (guards[side]?.personal == true) guards -= side
        // Who trapped the other one has left
        free(side.other)
        update(side.other) { it.copy(lockTurns = 0, syrup = 0, volatiles = it.volatiles - Volatile.OCTOLOCKED) }
        weighDown(side)
        enchant(side)
        if (side in state.passing) {
            state = state.copy(passing = state.passing - side)
            update(side) { it.receiving(team.current) }
        }
        if (side in state.shedding) {
            state = state.copy(shedding = state.shedding - side)
            update(side) { it.copy(substitute = team.current.substitute) }
        }
        if (side == SideId.PLAYER) countCoin()
        val holder = active(side)
        val stages = holder.stages.filterValues { it != 0 }.ifEmpty { null }
        val event = BattleEvent.Switched(
            side,
            team.active,
            index,
            stages,
            holder.confusion > 0,
            holder.substitute > 0,
            sprite = holder.form?.sprite,
        )
        val now = state.team(side)
        event.arrival = SeenArrival(seenFrom, now.seenIndex(index), seenHp(side), holder.status, now.disguiseOf(holder))
        emit(event)
    }
}
