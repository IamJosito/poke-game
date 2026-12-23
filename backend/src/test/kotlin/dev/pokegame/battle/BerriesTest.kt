package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private val FAMILIES = listOf("status-berry", "healing-berry", "pinch-berry", "reaction-berry")

/** Those that raise one stage of a stat with a quarter of the HP */
private val RAISING = mapOf(
    "liechi-berry" to Stat.ATTACK,
    "ganlon-berry" to Stat.DEFENSE,
    "salac-berry" to Stat.SPEED,
    "petaya-berry" to Stat.SPECIAL_ATTACK,
    "apicot-berry" to Stat.SPECIAL_DEFENSE,
)

/** Those that heal a third, with a nature that dislikes each one and another that does not */
private val FLAVOURED = mapOf(
    "figy-berry" to ("bold" to "adamant"),
    "wiki-berry" to ("adamant" to "bold"),
    "mago-berry" to ("brave" to "bold"),
    "aguav-berry" to ("naughty" to "bold"),
    "iapapa-berry" to ("lonely" to "bold"),
)

class BerriesTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)

    /** Snorlax holding [item], with [hp] left, against one that does nothing unless told */
    private fun holder(
        item: String?,
        rival: NewPokemon = plain(GEODUDE, "splash", "tackle"),
        hp: (Int) -> Int = { it },
        change: (Combatant) -> Combatant = { it },
    ) = duel(plain(SNORLAX, "splash", "tackle", "take-down", "double-edge", "belly-drum", "rest").holding(item), rival)
        .withPlayer { change(it.copy(hp = hp(it.stats.hp))) }

    private val TurnResult.eaten get() = all<Item>().map { it.item }
    private val max = duel(plain(SNORLAX, "splash")).player.current.stats.hp

    @Test
    fun `there are 29 berries, and each one does something`() {
        val berries = HeldItemCatalog.ITEMS.filter { it.family in FAMILIES }.map { it.id }.toSet()
        assertEquals(29, berries.size)
        assertEquals(berries, BERRIES.keys)
        // With all its HP, its PP and nothing wrong none is eaten
        berries.forEach { assertEquals(it, holder(it).play("splash").mine.heldItem) }
    }

    @Test
    fun `each berry cures its own status and no other`() {
        val cures = mapOf(
            "cheri-berry" to setOf(Status.PARALYSIS),
            "chesto-berry" to setOf(Status.SLEEP),
            "pecha-berry" to setOf(Status.POISON, Status.BAD_POISON),
            "rawst-berry" to setOf(Status.BURN),
            "aspear-berry" to setOf(Status.FREEZE),
            "persim-berry" to setOf(Status.CONFUSION),
            "lum-berry" to Status.entries.toSet(),
        )
        for ((berry, cured) in cures) {
            for (status in Status.entries) {
                val turn = BattleTurn(holder(berry), Unlucky())
                turn.inflict(me, status)
                turn.eatBerries()
                val now = turn.active(me)
                val well = now.status == null && now.confusion == 0
                assertEquals(status in cured, well, "$berry and $status")
                assertEquals(if (well) null else berry, now.heldItem)
                assertEquals(if (well) berry else null, now.spentItem)
                val told = listOf(StatusApplied(me, status), Item(me, SNORLAX, berry, true), StatusCured(me, status))
                assertEquals(if (well) told else told.take(1), turn.events)
            }
        }
    }

    @Test
    fun `Lum cures a status and the confusion at once`() {
        val turn = BattleTurn(holder("lum-berry") { it.copy(confusion = 3, status = Status.BURN) }, Unlucky())
        turn.eatBerries()
        assertEquals(listOf(Status.BURN, Status.CONFUSION), turn.events.filterIsInstance<StatusCured>().map { it.status })
    }

    @Test
    fun `a status is cured before the one that has got it moves, and also the sleep of a Rest`() {
        val put = holder("chesto-berry", plain(charizard, "spore")).play("tackle", "spore", Lucky())
        assertEquals(listOf("chesto-berry"), put.eaten)
        assertEquals(listOf(foe, me), put.all<MoveUsed>().map { it.side })

        val rested = holder("chesto-berry", hp = { it / 2 }).play("rest")
        assertEquals(max, rested.mine.hp)
        assertNull(rested.mine.status)
    }

    @Test
    fun `it is eaten as it comes out with a problem, and when the hazards give it one`() {
        val team = listOf(plain(charizard, "splash"), plain(SNORLAX, "splash").holding("pecha-berry"))
        val state = teams(team, listOf(plain(GEODUDE, "splash")))
        fun comesOut(from: BattleState) = BattleEngine.playTurn(from, Action.Switch(1), Action.UseMove("splash"), Unlucky())

        val sick = state.player.members[1].copy(status = Status.POISON)
        val poisoned = comesOut(state.copy(player = state.player.copy(members = listOf(state.player.current, sick))))
        assertEquals(listOf("pecha-berry"), poisoned.eaten)
        assertNull(poisoned.mine.status)

        val spiked = comesOut(state.copy(sides = mapOf(me to SideState(hazards = mapOf(Hazard.TOXIC_SPIKES to 2)))))
        assertEquals(listOf("pecha-berry"), spiked.eaten)
        assertNull(spiked.mine.status)
    }

    @Test
    fun `Oran gives 10 HP and Sitrus a quarter, with half the HP or less`() {
        for ((berry, amount) in mapOf("oran-berry" to 10, "sitrus-berry" to max / 4)) {
            assertEquals(emptyList(), holder(berry, hp = { it / 2 + 1 }).play("splash").eaten, berry)
            val eaten = holder(berry, hp = { it / 2 }).play("splash")
            assertEquals(listOf(berry), eaten.eaten)
            assertEquals(listOf(Heal(me, amount, max / 2 + amount)), eaten.all<Heal>())
            assertEquals(emptyList(), eaten.state.play("splash").eaten)
        }
    }

    @Test
    fun `the flavoured ones give a third with a quarter left, and confuse who does not like them`() {
        for ((berry, natures) in FLAVOURED) {
            fun eat(nature: String, hp: (Int) -> Int = { it / 4 }) =
                duel(plain(SNORLAX, "splash").copy(nature = nature, heldItem = berry), plain(GEODUDE, "splash"))
                    .let { state -> state.withPlayer { it.copy(hp = hp(it.stats.hp)) } }
                    .play("splash")
            val (disliked, fine) = natures
            assertEquals(emptyList(), eat(fine) { it / 4 + 1 }.eaten, berry)
            val healed = eat(fine)
            assertEquals(healed.mine.stats.hp.let { it / 4 + it / 3 }, healed.mine.hp, berry)
            assertEquals(0, healed.mine.confusion, berry)
            assertEquals(listOf(StatusApplied(me, Status.CONFUSION)), eat(disliked).all<StatusApplied>(), berry)
            assertEquals(0, eat("hardy").mine.confusion)
        }
        val own = able("own-tempo", SNORLAX, "splash").copy(nature = "bold", heldItem = "figy-berry")
        val calm = duel(own).withPlayer { it.copy(hp = 10) }.play("splash")
        assertEquals(listOf("figy-berry") to 0, calm.eaten to calm.mine.confusion)
    }

    @Test
    fun `Leppa gives 10 PP to the move that has run out, up to its limit`() {
        fun left(move: String, pp: Int) = holder("leppa-berry") { own ->
            own.copy(moves = own.moves.map { if (it.id == move) it.copy(pp = pp) else it })
        }.play(move)
        assertEquals(emptyList(), left("tackle", 2).eaten)
        val refilled = left("tackle", 1)
        assertTrue(Message(MessageKey.PP_RESTORED, me, move = "tackle", amount = 10) in refilled.events)
        assertEquals(10, refilled.mine.moves.single { it.id == "tackle" }.pp)
        val few = Pokedex.move("rest").pp
        assertEquals(minOf(10, few), left("rest", 1).mine.moves.single { it.id == "rest" }.pp)
    }

    @Test
    fun `each one raises its stat with a quarter of the HP, unless it is at its limit`() {
        for ((berry, stat) in RAISING) {
            assertEquals(emptyList(), holder(berry, hp = { it / 4 + 1 }).play("splash").eaten, berry)
            val raised = holder(berry, hp = { it / 4 }).play("splash")
            assertEquals(listOf(StatChanged(me, stat, 1, 1)), raised.all<StatChanged>(), berry)
            val full = holder(berry, hp = { it / 4 }) { it.copy(stages = mapOf(stat to 6)) }.play("splash")
            assertEquals(berry, full.mine.heldItem)
        }
    }

    @Test
    fun `Lansat makes the critical hits two steps more likely, unless they already are`() {
        val pumped = holder("lansat-berry", hp = { it / 4 }).play("splash")
        assertTrue(pumped.mine.focused)
        assertTrue(Message(MessageKey.PUMPED, me) in pumped.events)
        assertEquals("lansat-berry", holder("lansat-berry", hp = { it / 4 }) { it.copy(focused = true) }.play("splash").mine.heldItem)
        assertEquals("lansat-berry", holder("lansat-berry", hp = { it / 4 + 1 }).play("splash").mine.heldItem)
    }

    @Test
    fun `Starf raises two stages of any stat but accuracy and evasion`() {
        val stats = (0..4).map { drawn ->
            val turn = BattleTurn(holder("starf-berry", hp = { it / 4 }), Always(drawn))
            turn.eatBerries()
            turn.events.filterIsInstance<StatChanged>().single().also { assertEquals(2, it.change) }.stat
        }
        assertEquals(RAISING.values.toSet(), stats.toSet())

        val most = RAISING.values.associateWith { 6 }
        val last = holder("starf-berry", hp = { it / 4 }) { it.copy(stages = most + (Stat.SPEED to 5)) }.play("splash")
        assertEquals(listOf(StatChanged(me, Stat.SPEED, 1, 6)), last.all<StatChanged>())
        assertEquals("starf-berry", holder("starf-berry", hp = { it / 4 }) { it.copy(stages = most) }.play("splash").mine.heldItem)
    }

    @Test
    fun `Micle makes only the next move a fifth more accurate`() {
        val eaten = holder("micle-berry", hp = { it / 4 }).play("splash")
        assertEquals(listOf("micle-berry"), eaten.eaten)
        assertTrue(eaten.mine.aiming)
        val move = Pokedex.move("take-down")
        assertEquals(85, hitChance(move, eaten.mine.copy(aiming = false), eaten.theirs))
        assertEquals(85 * 4915 / 4096, hitChance(move, eaten.mine, eaten.theirs))

        // What is for itself does not use it up
        val waited = eaten.state.play("splash")
        assertTrue(waited.mine.aiming)
        // 94 out of 100 misses without it
        val hit = waited.state.play("take-down", random = Always(94))
        assertFalse(hit.mine.aiming)
        assertTrue(hit.all<Damage>().any { it.side == foe })
        assertFalse(waited.mine.recalled().aiming)
    }

    @Test
    fun `Custap goes first among those of its priority in the next turn`() {
        fun order(hp: (Int) -> Int, own: String = "tackle", other: String = "tackle") =
            holder("custap-berry", plain(charizard, "tackle", "quick-attack"), hp).play(own, other)
        val slow = order({ it / 4 + 1 })
        assertEquals(foe to emptyList(), slow.all<MoveUsed>().first().side to slow.eaten)

        val rushed = order({ it / 4 })
        assertEquals(listOf(Item(me, SNORLAX, "custap-berry", true), Message(MessageKey.RUSHES, me), MoveUsed(me, "tackle")), rushed.events.take(3))
        // Not before a move of more priority, for which it is eaten all the same
        val outrun = order({ it / 4 }, other = "quick-attack")
        assertEquals(foe to listOf("custap-berry"), outrun.all<MoveUsed>().first().side to outrun.eaten)
    }

    @Test
    fun `Custap is kept while it recharges or changes`() {
        val team = listOf(plain(SNORLAX, "hyper-beam").holding("custap-berry"), plain(charizard, "splash"))
        val state = teams(team, listOf(plain(GEODUDE, "splash"))).withPlayer { it.copy(hp = 10) }
        val away = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(emptyList(), away.eaten)
        val tired = state.withPlayer { it.copy(lock = Lock(LockKind.RECHARGE, "hyper-beam")) }
        assertEquals(emptyList(), tired.play("hyper-beam").eaten)
    }

    @Test
    fun `Enigma gives a quarter after a super effective hit`() {
        fun hit(move: String) = holder("enigma-berry", plain(charizard, move)).play("splash", move)
        val strong = hit("low-kick")
        val taken = strong.all<Damage>().single().amount
        assertEquals(listOf("enigma-berry"), strong.eaten)
        assertEquals(max - taken + minOf(max / 4, taken), strong.mine.hp)
        assertEquals(emptyList(), hit("flamethrower").eaten)
    }

    @Test
    fun `Jaboca and Rowap take an eighth from who hits with their class of move`() {
        fun hit(berry: String, move: String, ability: String = NO_ABILITY) =
            holder(berry, able(ability, charizard, move)).play("splash", move)
        for ((berry, own, other) in listOf(
            Triple("jaboca-berry", "tackle", "flamethrower"),
            Triple("rowap-berry", "flamethrower", "tackle"),
        )) {
            val back = hit(berry, own)
            assertEquals(listOf(berry), back.eaten)
            assertEquals(listOf(back.theirs.stats.hp / 8), back.lostTo(DamageSource.ITEM).map { it.amount })
            assertEquals(emptyList(), hit(berry, other).eaten)
            assertEquals(emptyList(), hit(berry, own, "magic-guard").eaten)
        }
        // Fixed damage and Struggle are of a class too
        assertEquals(listOf("jaboca-berry"), hit("jaboca-berry", "seismic-toss").eaten)
        val empty = holder("jaboca-berry", plain(charizard, "tackle")).withRival { own ->
            own.copy(moves = own.moves.map { it.copy(pp = 0) })
        }
        assertEquals(listOf("jaboca-berry"), empty.play("splash", "tackle").eaten)
        assertEquals(emptyList(), hit("jaboca-berry", "explosion").eaten)
    }

    @Test
    fun `Kee and Maranga raise the defense a hit was against, but not after a Sheer Force`() {
        fun hit(berry: String, move: String, ability: String = NO_ABILITY, stages: Map<Stat, Int> = emptyMap()) =
            holder(berry, able(ability, charizard, move)) { it.copy(stages = stages) }.play("splash", move)
        assertEquals(listOf(StatChanged(me, Stat.DEFENSE, 1, 1)), hit("kee-berry", "tackle").all<StatChanged>())
        assertEquals(emptyList(), hit("kee-berry", "flamethrower").eaten)
        assertEquals(listOf(StatChanged(me, Stat.SPECIAL_DEFENSE, 1, 1)), hit("maranga-berry", "flamethrower").all<StatChanged>())
        assertEquals(emptyList(), hit("maranga-berry", "tackle").eaten)
        assertEquals(emptyList(), hit("maranga-berry", "flamethrower", "sheer-force").eaten)
        assertEquals(listOf("kee-berry"), hit("kee-berry", "tackle", "sheer-force").eaten)
        assertEquals(emptyList(), hit("kee-berry", "tackle", stages = mapOf(Stat.DEFENSE to 6)).eaten)
    }

    @Test
    fun `none is eaten by who has just fainted`() {
        for (berry in BERRIES.keys) {
            val beaten = holder(berry, plain(charizard, "low-kick", "flamethrower"), { 1 }).let { state ->
                // Custap would go off as the turn begins
                if (berry == "custap-berry") state.withPlayer { it.copy(hp = it.stats.hp, stats = it.stats.copy(defense = 1)) } else state
            }.play("splash", if (berry in setOf("rowap-berry", "maranga-berry")) "flamethrower" else "low-kick")
            assertTrue(beaten.mine.fainted, berry)
            assertEquals(emptyList(), beaten.eaten, berry)
        }
    }

    @Test
    fun `in a move of several hits only what answers to each one does not wait for the last`() {
        fun hits(berry: String, change: (Combatant) -> Combatant = { it }) =
            holder(berry, plain(charizard, "bullet-seed"), change = change).play("splash", "bullet-seed")
        fun BattleEvent.isHit() = this is Damage && source == DamageSource.MOVE
        fun TurnResult.hitsAfterEating() = events.dropWhile { it !is Item }.count { it.isHit() }

        val back = hits("jaboca-berry")
        val all = back.events.count { it.isHit() }
        assertTrue(all > 1)
        assertEquals(all - 1, back.hitsAfterEating())
        for ((berry, hp) in mapOf("sitrus-berry" to max / 2 + 1, "salac-berry" to max / 4 + 1, "kee-berry" to max)) {
            val waited = hits(berry) { it.copy(hp = hp, stats = it.stats.copy(defense = 300)) }
            assertEquals(listOf(berry), waited.eaten)
            assertEquals(0, waited.hitsAfterEating(), berry)
        }
        // The one that is hitting faints halfway
        val stopped = holder("jaboca-berry", plain(charizard, "bullet-seed")).withRival { it.copy(hp = 1) }.play("splash", "bullet-seed")
        assertEquals(1, stopped.events.count { it.isHit() })
        assertEquals(Outcome.WON, stopped.state.outcome)
    }

    @Test
    fun `Sitrus is eaten after any damage`() {
        fun ate(state: BattleState, own: String = "splash", other: String = "splash") {
            val result = state.play(own, other)
            assertEquals(listOf("sitrus-berry"), result.eaten)
            val at = result.events.indexOfFirst { it is Item }
            assertTrue(result.events.take(at).any { it is Damage && it.side == me })
        }
        fun near(rival: NewPokemon = plain(GEODUDE, "splash", "tackle"), change: (Combatant) -> Combatant = { it }) =
            holder("sitrus-berry", rival, { it / 2 + 1 }, change)
        ate(near(), other = "tackle")
        ate(near(), own = "double-edge")
        ate(near(), own = "belly-drum")
        ate(near().copy(weather = WeatherState(Weather.SANDSTORM, 3)))
        ate(near { it.copy(status = Status.BURN) })
        ate(near { it.copy(trapTurns = 3) })
        ate(near { it.copy(seeded = true) })
        ate(near { it.copy(cursed = true) })
        ate(near().copy(futures = mapOf(me to FutureSight(1, 0))))

        val team = listOf(plain(charizard, "splash"), plain(SNORLAX, "splash").holding("sitrus-berry"))
        val state = teams(team, listOf(plain(GEODUDE, "splash")))
        val rocky = state.copy(
            player = state.player.copy(members = listOf(state.player.current, state.player.members[1].copy(hp = max / 2 + 1))),
            sides = mapOf(me to SideState(hazards = mapOf(Hazard.STEALTH_ROCK to 1))),
        )
        assertEquals(listOf("sitrus-berry"), BattleEngine.playTurn(rocky, Action.Switch(1), Action.UseMove("splash"), Unlucky()).eaten)
    }

    @Test
    fun `a Yawn is cured at the end of the turn, and Dragon Tail lets it eat before it leaves`() {
        val drowsy = holder("lum-berry") { it.copy(drowsy = 1) }.play("splash")
        assertEquals(listOf("lum-berry"), drowsy.eaten)

        val team = listOf(plain(SNORLAX, "splash").holding("sitrus-berry"), plain(charizard, "splash"))
        val state = teams(team, listOf(plain(charizard, "dragon-tail"))).withPlayer { it.copy(hp = max / 2 + 1) }
        val dragged = state.play("splash", "dragon-tail", Always(1))
        assertEquals(1, dragged.state.player.active)
        assertEquals("sitrus-berry", dragged.state.player.members[0].spentItem)
        assertTrue(dragged.events.indexOfFirst { it is Item } < dragged.events.indexOfFirst { it is BattleEvent.Switched })
    }

    @Test
    fun `Future Sight sets off those that answer to a special hit`() {
        fun foreseen(berry: String) =
            holder(berry).copy(futures = mapOf(me to FutureSight(1, 0))).play("splash")
        assertEquals(listOf("maranga-berry"), foreseen("maranga-berry").eaten)
        assertEquals(1, foreseen("rowap-berry").lostTo(DamageSource.ITEM).size)
        assertEquals(emptyList(), foreseen("jaboca-berry").eaten)
    }

    @Test
    fun `when both eat at once the faster one goes first, and nobody eats once the battle is over`() {
        val both = holder("sitrus-berry", plain(charizard, "splash").holding("oran-berry"), { it / 2 })
            .withRival { it.copy(hp = it.stats.hp / 2) }.play("splash")
        assertEquals(listOf("oran-berry", "sitrus-berry"), both.eaten)

        val won = holder("sitrus-berry", hp = { it / 2 + 1 }).withRival { it.copy(hp = 1) }.play("double-edge")
        assertEquals(Outcome.WON, won.state.outcome)
        assertTrue(won.mine.hp * 2 <= max)
        assertEquals(emptyList(), won.eaten)
    }

    @Test
    fun `a battle without items draws the same as ever`() {
        /** Counts what is drawn */
        class Counting(private val from: Random = Random(7)) : Random() {
            var drawn = 0
            override fun nextBits(bitCount: Int): Int {
                drawn++
                return from.nextBits(bitCount)
            }
        }
        val random = Counting()
        val turn = BattleTurn(holder(null, plain(SNORLAX, "splash"), { 1 }), random)
        turn.eatBerries()
        assertEquals(0 to emptyList<BattleEvent>(), random.drawn to turn.events)
    }

    @Test
    fun `what has been spent is told of both sides, and is kept in the saved battle`() {
        val result = holder("oran-berry", plain(charizard, "splash").holding("sitrus-berry"), { it / 2 })
            .withRival { it.copy(hp = it.stats.hp / 2) }.play("splash")
        val state = Json.decodeFromString<BattleState>(Json.encodeToString(result.state))
        fun told(side: SideId) = state.team(side).toResponse(state, side).members.single()
        assertEquals("oran-berry" to null, told(me).let { it.spentItem to it.heldItem })
        assertEquals("sitrus-berry" to null, told(foe).let { it.spentItem to it.heldItem })
        assertEquals(listOf("normal"), told(me).types)
        val soaked = state.withPlayer { it.copy(typeOverride = listOf("water")) }
        assertEquals(listOf("water"), soaked.player.toResponse(soaked, me).members.single().types)
    }
}
