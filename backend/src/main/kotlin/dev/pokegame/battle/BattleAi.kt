package dev.pokegame.battle

import dev.pokegame.pokedex.Move
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random

/** The roll the AI counts on, about the middle one */
private const val USUAL_ROLL = 92

/** How the rival plays, by the difficulty of the battle */
object BattleAi {
    /**
     * As the rival knows it: the item and the ability of the player only count once it has seen them. Without
     * having seen it, holding one it does not know of and holding none look the same. An easy rival, or
     * one that does not [remember], never learns the ability. One disguised by its Illusion is for it who it looks like
     */
    private fun BattleState.known(remember: Boolean = true): BattleState {
        val seen = fooled()
        val foe = seen.player.current
        val state = if (foe.heldItem == null || foe.itemSeen) seen else seen.copy(player = player.with(foe.copy(heldItem = null)))
        return state.readBy(seen = remember && rules.difficulty != Difficulty.EASY)
    }

    fun action(state: BattleState, random: Random = Random.Default): Action {
        // Now and then a normal one forgets all it knows
        val careless = state.rules.difficulty == Difficulty.NORMAL && random.nextInt(4) == 0
        return decide(state.known(remember = !careless), random, careless)
    }

    /** Those of [moves] that do something, if there are any. When there are none, what is of no use may even help the foe */
    private fun careful(state: BattleState, moves: List<Move>): List<Move> {
        val (self, foe) = state.rival.current to state.player.current
        val useful = moves.filterNot { pointless(state, it) }
        return useful.filterNot { ineffective(it, self, foe, state.conditions()) }.ifEmpty { useful }.ifEmpty { moves }
    }

    private fun decide(state: BattleState, random: Random, careless: Boolean): Action {
        val self = state.rival.current
        val foe = state.player.current
        val conditions = state.conditions()
        self.lock?.let { return Action.UseMove(it.move) }
        val all = state.usableMoves(SideId.RIVAL).map { Pokedex.move(it.id).usedBy(self, foe, conditions) }
        if (all.isEmpty()) {
            return Action.UseMove(BattleConfig.STRUGGLE)
        }
        // It only faints itself to finish the foe or when it has little left
        val usable = all.filter {
            (it.id !in BattleConfig.SELF_FAINTING && it.id !in PARTING_MOVES && !self.endsItselfWith(it)) ||
                self.hp * 4 <= self.stats.hp || expected(it, self, foe, state) >= foe.hp
        }.ifEmpty { all }.let { some ->
            if (careless || state.rules.difficulty == Difficulty.EASY) {
                some.filterNot { pointless(state, it) }.ifEmpty { some }
            } else {
                careful(state, some)
            }
        }
        val sleepTalk = usable.firstOrNull { it.id == SLEEP_TALK && !self.aboutToWake }
        if (sleepTalk != null && state.rules.difficulty != Difficulty.EASY) return Action.UseMove(sleepTalk.id)
        val move = when (state.rules.difficulty) {
            Difficulty.EASY -> usable.random(random)
            Difficulty.NORMAL -> if (careless) usable.random(random) else strongest(usable, self, foe, state, random)
            Difficulty.HARD, Difficulty.VERY_HARD -> smart(state, usable, random)
            // Gym leaders also switch when the player has the upper hand
            Difficulty.BOSS -> {
                if (state.leavesBeforePerishing()) return Action.Switch(replacement(state))
                betterMatchup(state)?.let { return Action.Switch(it) }
                smart(state, usable, random)
            }
        }
        return Action.UseMove(move.id)
    }

    /** Who the rival sends out after a fainted one: in order, or the best one against the player */
    fun replacement(state: BattleState): Int = choose(state.known())

    private fun choose(state: BattleState): Int {
        val bench = state.rival.bench
        if (state.rules.difficulty <= Difficulty.NORMAL) {
            return bench.first()
        }
        return bench.maxBy { matchup(state.rival.members[it], state.player.current, state) }
    }

    /** Who the rival brings back with a Revival Blessing, chosen as who it sends out */
    fun revived(state: BattleState): Int = state.known().run {
        val fallen = choices(SideId.RIVAL)
        if (rules.difficulty <= Difficulty.NORMAL) {
            fallen.first()
        } else {
            fallen.maxBy { matchup(rival.members[it], player.current, this) }
        }
    }

    /** The damage [move] can be expected to do, counting how often it hits */
    private fun expected(move: Move, user: Combatant, foe: Combatant, state: BattleState): Int {
        val self = user.wielding(move)
        val conditions = state.conditions()
        // It hits with another one, which is always the same one as things are
        if (move.id == NATURE_POWER) {
            return expected(Pokedex.move(naturalMove(conditions.terrain)).usedBy(self, foe, conditions), user, foe, state)
        }
        if (move.damageClass == "status") return 0
        val multiplier = multiplierOf(move, self, foe, conditions.weather)
        if (multiplier == 0.0) return 0
        if (cannotWork(move, self, foe) || conditions.stops(move, foe) || takesIn(move, self, foe, conditions.weather)) return 0
        // It is going to lose the turn anyway
        if (self.loafing) return 0
        // There is no hit to give back yet
        if (move.id in PARRYING_MOVES || unaffected(move, self, foe) || unsure(state, move)) return 0
        val amount = fixedDamage(move, self, foe)
            ?: run {
                val physical = move.damageClass == "physical"
                val speeds = self.speed(conditions) to foe.speed(conditions)
                val power = move.power ?: variedPower(move, self, foe, speeds.first, speeds.second) ?: 0
                val changed = changedPower(move, armedPower(move, power, self, foe), self, foe, conditions, state.rival)
                // The rival can only guess who will go first
                val known = if (move.id in AHEAD && speeds.first != speeds.second && (speeds.first > speeds.second) != state.reversed) changed * 2 else changed
                val accuracy = hitChance(move, self, foe, conditions) ?: 100
                expectedHits(move, known, state.rival, accuracy).sumOf { (hit, odds) ->
                    val dealt = damage(
                        self.adapted(move),
                        foe,
                        hit,
                        move.type,
                        physical,
                        roll = USUAL_ROLL,
                        conditions = conditions,
                        multiplier = multiplier,
                        hitsDefense = physical || move.id == SECRET_SWORD,
                        move = move.id,
                    )
                    (dealt * odds).toInt()
                }
            }
        val taken = if (move.id == HOLD_BACK) minOf(amount, foe.hp - 1) else amount
        // It does not get to the foe in this turn, however strong it is
        val left = if (behindSubstitute(move, self, foe)) minOf(taken, foe.substitute, foe.hp - 1) else taken
        return discounted(move, left * (hitChance(move, self, foe, conditions) ?: 100) / 100, self, conditions)
    }

    /** Whether what [move] costs would knock it out */
    private fun Combatant.endsItselfWith(move: Move): Boolean =
        move.id in BattleConfig.COSTLY && hp * 2 <= stats.hp + 1 && ability != "magic-guard"

    private fun strongest(
        moves: List<Move>,
        self: Combatant,
        foe: Combatant,
        state: BattleState,
        random: Random,
    ): Move {
        val best = moves.maxOf { expected(it, self, foe, state) }
        return moves.filter { expected(it, self, foe, state) == best }.random(random)
    }

    /** Finishes the foe when it can, and uses statuses and stats while it is healthy */
    private fun smart(state: BattleState, moves: List<Move>, random: Random): Move {
        val self = state.rival.current
        val foe = state.player.current
        val finishers = moves.filter { expected(it, self, foe, state) >= foe.hp }
        if (finishers.isNotEmpty()) {
            // Without giving itself up when there is another way
            return finishers.filterNot { it.id in PARTING_MOVES }.ifEmpty { finishers }
                .maxWith(compareBy<Move> { it.priority }.thenBy { it.accuracy ?: 100 })
        }
        val healthy = self.hp * 2 > self.stats.hp
        val statuses = moves.filter {
            it.damageClass == "status" &&
                (
                    worthwhile(state, it) ||
                        (
                            it.effect.ailment != null && !isSideMove(it) && it.id !in FOE_EFFECT_MOVES &&
                                it.id !in ITEM_MOVES &&
                                it.id !in SELF_MOVES && !it.hasOwnRules && foe.status == null && foe.confusion == 0
                            ) ||
                        (it.effect.statChanges.isNotEmpty() && it.id != PARTING_SHOT && !it.hasOwnRules && self.stages.isEmpty() && foe.stages.isEmpty())
                    )
        }
        val farewells = moves.filter { it.id == "destiny-bond" || it.id == GRUDGE || (it.id in PARTING_MOVES && it.id != FINAL_GAMBIT) }
        if (farewells.isNotEmpty() && self.hp * 4 <= self.stats.hp && random.nextInt(2) == 0) {
            return farewells.random(random)
        }
        val cures = moves.filter { recovers(it, self) }
        if (cures.isNotEmpty() && random.nextInt(2) == 0) {
            return cures.random(random)
        }
        val parry = moves.firstOrNull { answers(it, foe) }
        if (parry != null && healthy && random.nextInt(4) == 0) {
            return parry
        }
        if (healthy && statuses.isNotEmpty() && random.nextInt(3) == 0) {
            return statuses.random(random)
        }
        // Leaving the foe without its item, or with something worse, is worth hitting a little less
        val best = moves.maxOf { expected(it, self, foe, state) }
        val disarming = moves.filter { (disarms(it, self, foe) || leavesMore(state, it)) && expected(it, self, foe, state) * 3 >= best * 2 }
        return strongest(disarming.ifEmpty { moves }, self, foe, state, random)
    }

    /** How well [member] does against [foe]: what it can do minus what it may take */
    private fun matchup(member: Combatant, foe: Combatant, state: BattleState): Double {
        val conditions = state.conditions()
        val self = member.onceOut()
        val attack = self.moves.maxOfOrNull {
            expected(Pokedex.move(it.id).usedBy(self, foe, conditions), self, foe, state)
        } ?: 0
        val weakness = foe.types.maxOf { effectiveness(it, self.types) }
        // It only attacks every other turn
        val often = if (self.ability == TRUANT) 0.5 else 1.0
        return often * attack / maxOf(foe.stats.hp, 1) - weakness / 4
    }

    /** A member to switch to when the foe has the upper hand and somebody else does clearly better */
    private fun betterMatchup(state: BattleState): Int? {
        val self = state.rival.current
        val foe = state.player.current
        if (state.trapped(SideId.RIVAL)) return null
        if (foe.types.none { effectiveness(it, self.types) > 1 }) return null
        val bench = state.rival.bench
        val best = bench.maxByOrNull { matchup(state.rival.members[it], foe, state) } ?: return null
        return best.takeIf { matchup(state.rival.members[it], foe, state) > matchup(self, foe, state) + 0.5 }
    }
}
