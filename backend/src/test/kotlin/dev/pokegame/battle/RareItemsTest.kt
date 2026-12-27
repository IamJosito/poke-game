package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Fainted
import dev.pokegame.battle.BattleEvent.HazardChanged
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.captures.NewPokemon
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.items.ItemRarity
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val CHANSEY = 113
private const val MEW = 151
private const val GOLBAT = 42

class RareItemsTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)
    private val TurnResult.used get() = all<Item>().map { Triple(it.side, it.item, it.spent) }
    private fun TurnResult.taken(side: SideId, source: DamageSource = DamageSource.MOVE) =
        all<Damage>().filter { it.side == side && it.source == source }.map { it.amount }

    private fun BattleState.replace(index: Int) = BattleEngine.replace(this, index, Unlucky())
    private fun BattleState.reload(): BattleState =
        Json.decodeFromString<BattleState>(Json.encodeToString(this)).also { assertEquals(this, it) }

    /** What [side] may choose now */
    private fun BattleState.free(side: SideId = me) = usableMoves(side).map { it.id }
    private fun BattleState.reason(move: String, side: SideId = me) = blockOf(side, move)?.reason
    private fun BattleState.on(side: SideId, vararg hazards: Pair<Hazard, Int>) =
        copy(sides = mapOf(side to SideState(hazards = hazards.toMap())))

    /** [own] and a Snorlax behind against Geodude and another Snorlax */
    private fun pair(own: NewPokemon, other: NewPokemon = plain(GEODUDE, "splash", "tackle"), rules: BattleRules = TRAINER) =
        teams(listOf(own, plain(SNORLAX, "splash", "tackle")), listOf(other, plain(SNORLAX, "splash", "tackle")), rules)

    @Test
    fun `every item of the catalog has its rules or waits for its Pokemon`() {
        val ids = HeldItemCatalog.ITEMS.map { it.id }.toSet()
        assertEquals(ids, HELD_ITEMS.keys + AWAITING_THEIR_POKEMON)
        assertEquals(emptySet(), HELD_ITEMS.keys intersect AWAITING_THEIR_POKEMON)
        assertEquals(HeldItemCatalog.ITEMS.filter { it.rarity == ItemRarity.RARE }.map { it.id }.toSet(), RARE_ITEMS.keys)
        assertEquals(13, RARE_ITEMS.size)
        assertEquals(HeldItemCatalog.ITEMS.filter { it.family == "reward" }.map { it.id }.toSet(), REWARD_ITEMS.keys)
    }

    @Test
    fun `Choice Band, Specs and Scarf raise a stat by half, in silence`() {
        val target = plain(MEW, "splash")
        fun hit(item: String?, move: String, stats: (Combatant) -> Combatant = { it }) =
            duel(plain(SNORLAX, move).holding(item), target).withPlayer(stats).play(move)
        val stronger = { it: Combatant -> it.copy(stats = it.stats.copy(attack = it.stats.attack * 3 / 2)) }
        val smarter = { it: Combatant -> it.copy(stats = it.stats.copy(specialAttack = it.stats.specialAttack * 3 / 2)) }

        val band = hit("choice-band", "tackle")
        assertEquals(hit(null, "tackle", stronger).taken(foe), band.taken(foe))
        assertEquals(hit(null, "swift", smarter).taken(foe), hit("choice-specs", "swift").taken(foe))
        assertEquals(hit(null, "swift").taken(foe), hit("choice-band", "swift").taken(foe))
        assertEquals(hit(null, "tackle").taken(foe), hit("choice-specs", "tackle").taken(foe))
        assertEquals(emptyList(), band.used)
        assertFalse(band.mine.itemSeen)

        val slow = duel(plain(charizard, "tackle"), target).player.current
        val fast = duel(plain(charizard, "tackle").holding("choice-scarf"), target).player.current
        assertEquals(slow.stats.speed * 3 / 2, fast.speed())
        // It goes before one that was faster
        val first = duel(plain(MEW, "tackle").holding("choice-scarf"), plain(65, "tackle")).play("tackle", "tackle")
        assertEquals(listOf(me, foe), first.all<MoveUsed>().map { it.side })
        assertEquals(listOf(foe, me), duel(plain(MEW, "tackle"), plain(65, "tackle")).play("tackle", "tackle").all<MoveUsed>().map { it.side })
    }

    @Test
    fun `a choice item ties to the first move used, also after reloading`() {
        for (item in listOf("choice-band", "choice-specs", "choice-scarf")) {
            val state = duel(plain(SNORLAX, "tackle", "splash", "growl").holding(item))
            assertEquals(listOf("tackle", "splash", "growl"), state.free())
            val after = state.play("splash").state.reload()
            assertEquals(listOf("splash"), after.free())
            assertEquals(Block(BlockReason.CHOICE, move = "splash"), after.blockOf(me, "tackle"))
            assertNull(after.blockOf(me, "splash"))
            assertFalse(BattleEngine.runCatching { playTurn(after, Action.UseMove("tackle"), Action.UseMove("splash")) }.isSuccess)
            val response = after.player.toResponse(after, me).members.single().moves
            assertEquals(listOf(true, false, true), response.map { it.disabled })
            assertEquals(BlockResponse(BlockReason.CHOICE, move = "splash"), response.first().block)
        }
        assertEquals(3, duel(plain(SNORLAX, "tackle", "splash", "growl")).play("splash").state.free().size)
    }

    @Test
    fun `it also ties to a move that misses or is taken away, but not to one it could not start`() {
        val state = duel(plain(SNORLAX, "tackle", "dynamic-punch", "splash").holding("choice-band"))
        assertEquals(listOf("dynamic-punch"), state.play("dynamic-punch").also { assertEquals(emptyList(), it.taken(foe)) }.state.free())
        val asleep = state.withPlayer { it.copy(status = Status.SLEEP, statusTurns = 3) }.play("tackle").state
        assertEquals(3, asleep.free().size)
    }

    @Test
    fun `without PP, disabled or taunted, the tied move leaves only Struggle`() {
        val tied = duel(plain(SNORLAX, "tackle", "splash").holding("choice-band"), plain(GEODUDE, "splash", "disable", "taunt"))
        val empty = tied.play("tackle").state.withPlayer { user ->
            user.copy(moves = user.moves.map { if (it.id == "tackle") it.copy(pp = 0) else it })
        }
        assertEquals(emptyList(), empty.free())
        val struggled = empty.play("tackle")
        assertEquals(BattleConfig.STRUGGLE, struggled.all<MoveUsed>().first { it.side == me }.move)
        // Struggling does not tie to anything else
        assertEquals("tackle", struggled.mine.tiedTo)

        val disabled = tied.play("tackle", "disable").state
        assertEquals(emptyList(), disabled.free())
        assertEquals(BlockReason.DISABLED, disabled.reason("tackle"))
        assertEquals(BlockReason.CHOICE, disabled.reason("splash"))

        val taunted = tied.play("splash", "taunt").state
        assertEquals(emptyList(), taunted.free())
        assertEquals(BlockReason.TAUNTED, taunted.reason("splash"))
        assertEquals(BlockReason.CHOICE, taunted.reason("tackle"))
    }

    @Test
    fun `an Encore on the tied move changes nothing once it is over`() {
        var state = duel(plain(SNORLAX, "tackle", "splash").holding("choice-band"), plain(GEODUDE, "splash", "encore"))
            .play("tackle").state.play("tackle", "encore").state
        assertEquals(BlockReason.ENCORED, state.reason("splash"))
        assertEquals(listOf("tackle"), state.free())
        repeat(4) { state = state.play("tackle").state }
        assertNull(state.player.current.encored)
        assertEquals(BlockReason.CHOICE, state.reason("splash"))
    }

    @Test
    fun `a move of several turns ties from the first one and a called one to who calls it`() {
        val dig = duel(plain(SNORLAX, "dig", "tackle").holding("choice-band")).play("dig")
        assertEquals(1, dig.taken(foe).size)
        assertEquals(listOf("dig"), dig.state.free())

        val called = duel(plain(SNORLAX, "metronome", "tackle").holding("choice-scarf")).play("metronome", random = metronome("tackle"))
        assertEquals(listOf("metronome", "tackle"), called.all<MoveUsed>().filter { it.side == me }.map { it.move })
        assertEquals(listOf("metronome"), called.state.free())
    }

    @Test
    fun `leaving frees it, by a Teleport, a Baton Pass, a Roar or a switch`() {
        for (move in listOf("teleport", "baton-pass")) {
            val waiting = pair(plain(SNORLAX, move, "tackle").holding("choice-band")).play(move).state
            assertEquals(Phase.REPLACING, waiting.phase, move)
            val out = waiting.replace(1).state
            assertNull(out.player.members[0].choice, move)
            // Nor does the one that comes in get tied to it
            assertEquals(listOf("splash", "tackle"), out.free(), move)
        }
        val roared = pair(plain(SNORLAX, "tackle", "splash").holding("choice-band"), plain(GEODUDE, "roar")).play("tackle", "roar").state
        assertEquals(1, roared.player.active)
        assertNull(roared.player.members[0].choice)

        val tied = pair(plain(SNORLAX, "tackle", "splash").holding("choice-band")).play("tackle").state
        val away = BattleEngine.playTurn(tied, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        val back = BattleEngine.playTurn(away, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertEquals(listOf("tackle", "splash"), back.free())
    }

    @Test
    fun `the Eject Button of the other side leaves it tied, and Teleport with nobody left is Struggle`() {
        val state = pair(
            plain(SNORLAX, "tackle", "splash").holding("choice-band"),
            plain(SNORLAX, "splash").holding("eject-button"),
        ).play("tackle").state
        assertEquals(1, state.rival.active)
        assertEquals(listOf("tackle"), state.free())

        val alone = duel(plain(SNORLAX, "teleport", "tackle").holding("choice-band"))
            .withPlayer { it.copy(choice = Choice("choice-band", "teleport")) }
        assertEquals(emptyList(), alone.free())
    }

    @Test
    fun `it is free without the item, with another one or once it no longer knows the move`() {
        val tied = duel(plain(SNORLAX, "tackle", "splash").holding("choice-band")).play("tackle").state
        assertEquals(2, tied.withPlayer { it.copy(heldItem = null) }.free().size)
        assertEquals(2, tied.withPlayer { it.copy(heldItem = "choice-scarf") }.free().size)

        val ditto = duel(plain(132, "transform").holding("choice-scarf"), plain(MEW, "tackle", "splash")).play("transform")
        assertEquals(listOf("tackle", "splash"), ditto.state.free())
        assertEquals(listOf("tackle"), ditto.state.play("tackle").state.free())
    }

    @Test
    fun `a rival respects its own item, and what a hidden one of the player does is not known to it`() {
        val tied = duel(plain(GEODUDE, "splash"), plain(SNORLAX, "splash", "tackle").holding("choice-band")).play("splash").state
        repeat(20) { assertEquals(Action.UseMove("splash"), BattleAi.action(tied, Random(it))) }
        val vested = duel(plain(GEODUDE, "splash"), plain(SNORLAX, "growl", "tackle").holding("assault-vest"))
        repeat(20) { assertEquals(Action.UseMove("tackle"), BattleAi.action(vested, Random(it))) }

        for (item in listOf("assault-vest", "eviolite", "choice-scarf")) {
            for (seed in 1..20) {
                fun choice(held: String?) = BattleAi.action(
                    duel(plain(CHANSEY, "splash").holding(held), plain(charizard, "flamethrower", "slash", "growl"))
                        .let { it.copy(rules = it.rules.copy(difficulty = Difficulty.HARD)) },
                    Random(seed),
                )
                assertEquals(choice(null), choice(item), item)
            }
        }
    }

    @Test
    fun `Life Orb hits harder and takes a tenth for the whole move`() {
        val target = plain(MEW, "splash")
        val bare = duel(plain(SNORLAX, "tackle"), target).play("tackle")
        val orb = duel(plain(SNORLAX, "tackle").holding("life-orb"), target).play("tackle")
        assertEquals((bare.taken(foe).single() * 5324 / 4096.0).toInt(), orb.taken(foe).single())
        val tenth = orb.mine.stats.hp / 10
        assertEquals(listOf(tenth), orb.taken(me, DamageSource.OWN_ITEM))
        assertEquals(listOf(Triple(me, "life-orb", false)), orb.used)
        assertTrue(orb.mine.itemSeen)

        val twice = duel(plain(SNORLAX, "double-kick").holding("life-orb"), target).play("double-kick")
        assertEquals(2, twice.taken(foe).size)
        assertEquals(listOf(tenth), twice.taken(me, DamageSource.OWN_ITEM))
        // The fixed damage is the same, but it is paid for
        val fixed = duel(plain(SNORLAX, "seismic-toss").holding("life-orb"), target).play("seismic-toss")
        assertEquals(listOf(50), fixed.taken(foe))
        assertEquals(listOf(tenth), fixed.taken(me, DamageSource.OWN_ITEM))
    }

    @Test
    fun `Life Orb takes nothing without damage, nor with Magic Guard, Sheer Force or a Red Card`() {
        fun taken(own: NewPokemon, move: String, other: NewPokemon = plain(MEW, "splash")) =
            duel(own.holding("life-orb"), other).play(move).also {
                if (it.taken(me, DamageSource.OWN_ITEM).isEmpty()) assertEquals(emptyList(), it.used.filter { used -> used.first == me })
            }.taken(me, DamageSource.OWN_ITEM).size
        assertEquals(0, taken(plain(SNORLAX, "growl"), "growl"))
        assertEquals(0, taken(plain(SNORLAX, "dynamic-punch"), "dynamic-punch"))
        assertEquals(0, taken(plain(SNORLAX, "tackle"), "tackle", plain(GASTLY, "splash")))
        assertEquals(0, taken(able("magic-guard", SNORLAX, "tackle"), "tackle"))
        assertEquals(0, taken(plain(SNORLAX, "self-destruct"), "self-destruct"))
        // Only the moves with an additional effect
        assertEquals(0, taken(able("sheer-force", SNORLAX, "body-slam"), "body-slam"))
        assertEquals(1, taken(able("sheer-force", SNORLAX, "tackle"), "tackle"))

        val shown = pair(plain(SNORLAX, "tackle").holding("life-orb"), plain(MEW, "splash").holding("red-card")).play("tackle")
        assertEquals(1, shown.state.player.active)
        assertEquals(emptyList(), shown.taken(me, DamageSource.OWN_ITEM))
    }

    @Test
    fun `Life Orb also pays for a Struggle and for the Future Sight of who is still out`() {
        val empty = duel(plain(SNORLAX, "tackle").holding("life-orb"), plain(MEW, "splash"))
            .withPlayer { user -> user.copy(moves = user.moves.map { it.copy(pp = 0) }) }
        val struggled = empty.play("tackle")
        assertEquals(1, struggled.taken(me, DamageSource.RECOIL).size)
        assertEquals(1, struggled.taken(me, DamageSource.OWN_ITEM).size)

        fun foreseen(item: String?, leaves: Boolean): TurnResult {
            val state = pair(plain(SNORLAX, "future-sight", "splash").holding(item), plain(MEW, "splash")).play("future-sight").state
            fun pass(state: BattleState) = if (leaves && state.player.active == 0) {
                BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
            } else {
                state.play("splash")
            }
            return pass(pass(state).state)
        }
        val usual = foreseen(null, leaves = false).taken(foe).single()
        val stronger = foreseen("life-orb", leaves = false)
        assertEquals((usual * 5324 / 4096.0).toInt(), stronger.taken(foe).single())
        assertEquals(1, stronger.taken(me, DamageSource.OWN_ITEM).size)
        for (item in listOf("life-orb", "choice-specs")) {
            val gone = foreseen(item, leaves = true)
            assertEquals(usual, gone.taken(foe).single(), item)
            assertEquals(emptyList(), gone.used, item)
        }
    }

    @Test
    fun `Expert Belt only makes the super effective hits stronger, in silence`() {
        fun hit(item: String?, other: Int) = duel(plain(SNORLAX, "ice-beam").holding(item), plain(other, "splash")).play("ice-beam")
        assertEquals((hit(null, 148).taken(foe).single() * 4915 / 4096.0).toInt(), hit("expert-belt", 148).taken(foe).single())
        assertEquals(hit(null, MEW).events, hit("expert-belt", MEW).events)
        assertEquals(emptyList(), hit("expert-belt", 148).used)
    }

    @Test
    fun `Focus Sash holds on once with all its HP and is spent`() {
        val state = duel(plain(charizard, "earthquake", "fissure"), plain(PIKACHU, "splash").holding("focus-sash"))
        val held = state.play("earthquake")
        assertEquals(1, held.theirs.hp)
        assertEquals(listOf(Triple(foe, "focus-sash", true)), held.used)
        assertNull(held.theirs.heldItem)
        assertEquals("focus-sash", held.theirs.spentItem)
        assertEquals(foe, held.state.play("earthquake").all<Fainted>().single().side)

        val touched = state.withRival { it.copy(hp = it.hp - 1) }.play("earthquake")
        assertTrue(touched.theirs.fainted)
        assertEquals(emptyList(), touched.used)
        // A weaker hit does not wear it out
        val weak = duel(plain(charizard, "tackle"), plain(SNORLAX, "splash").holding("focus-sash")).play("tackle")
        assertEquals("focus-sash", weak.theirs.heldItem)
        // Neither do those that knock out at once get past it
        assertEquals(1, duel(plain(charizard, "fissure"), plain(PIKACHU, "splash").holding("focus-sash")).play("fissure", random = Lucky()).theirs.hp)
    }

    @Test
    fun `the second hit of a move goes through a spent Focus Sash, and Sturdy goes before it`() {
        val strong = duel(plain(charizard, "double-kick"), plain(RATTATA, "splash").holding("focus-sash"))
            .withPlayer { it.copy(stats = it.stats.copy(attack = 999)) }.play("double-kick")
        assertEquals(2, strong.taken(foe).size)
        assertEquals(1, strong.used.size)
        assertTrue(strong.theirs.fainted)

        val sturdy = duel(plain(charizard, "surf"), able("sturdy", GEODUDE, "splash").holding("focus-sash")).play("surf")
        assertEquals(1, sturdy.theirs.hp)
        assertEquals("focus-sash", sturdy.theirs.heldItem)
    }

    @Test
    fun `Assault Vest raises the Special Defense and does not let status moves be chosen`() {
        val tougher = { it: Combatant -> it.copy(stats = it.stats.copy(specialDefense = it.stats.specialDefense * 3 / 2)) }
        fun hit(item: String?, move: String, stats: (Combatant) -> Combatant = { it }) =
            duel(plain(charizard, move), plain(SNORLAX, "tackle").holding(item)).withRival(stats).play(move, "tackle")
        assertEquals(hit(null, "flamethrower", tougher).taken(foe), hit("assault-vest", "flamethrower").taken(foe))
        assertEquals(hit(null, "slash").taken(foe), hit("assault-vest", "slash").taken(foe))
        assertEquals(emptyList(), hit("assault-vest", "flamethrower").used)

        val state = duel(plain(SNORLAX, "tackle", "growl").holding("assault-vest")).reload()
        assertEquals(listOf("tackle"), state.free())
        assertEquals(Block(BlockReason.VEST), state.blockOf(me, "growl"))
        val pacific = duel(plain(SNORLAX, "growl", "splash").holding("assault-vest")).play("growl")
        assertEquals(BattleConfig.STRUGGLE, pacific.all<MoveUsed>().first { it.side == me }.move)
    }

    @Test
    fun `Eviolite makes tougher those that evolve in any official game`() {
        val here = Pokedex.species.mapNotNull { it.evolution?.from }.toSet()
        assertTrue(STILL_EVOLVING.containsAll(here))
        // Into one of a later generation: they are here also before it is in the game
        val later = setOf(
            "primeape", "magneton", "lickitung", "rhydon", "tangela", "electabuzz", "magmar", "togetic", "aipom", "yanma",
            "murkrow", "misdreavus", "girafarig", "dunsparce", "gligar", "sneasel", "piloswine", "porygon2", "stantler",
            "ursaring", "bisharp",
        )
        val evolving = STILL_EVOLVING.map { Pokedex.species(it).name }.toSet()
        assertTrue(evolving.containsAll(later))
        assertEquals(emptySet(), evolving - later - here.map { Pokedex.species(it).name }.toSet())
        // Only their forms of Galar and Hisui evolve
        assertEquals(emptySet(), STILL_EVOLVING intersect setOf(83, 122, 211, 222))

        fun taken(id: Int, move: String, item: String?) = duel(plain(charizard, move), plain(id, "splash").holding(item)).play(move)
        for (move in listOf("slash", "flamethrower")) {
            for (id in listOf(CHANSEY, GOLBAT, RATTATA)) {
                assertTrue(taken(id, move, "eviolite").taken(foe).single() < taken(id, move, null).taken(foe).single(), "$id $move")
            }
            assertEquals(taken(SNORLAX, move, null).events, taken(SNORLAX, move, "eviolite").events)
        }
        assertEquals(emptyList(), taken(CHANSEY, "slash", "eviolite").used)
        val chansey = duel(plain(charizard, "slash"), plain(CHANSEY, "splash").holding("eviolite"))
        val tougher = duel(plain(charizard, "slash"), plain(CHANSEY, "splash"))
            .withRival { it.copy(stats = it.stats.copy(defense = it.stats.defense * 3 / 2)) }
        assertEquals(tougher.play("slash").taken(foe), chansey.play("slash").taken(foe))
    }

    @Test
    fun `Rocky Helmet hurts who touches it, once for each hit and also as it falls`() {
        fun against(move: String, own: NewPokemon = plain(SNORLAX, move), hp: Int? = null) =
            duel(own, plain(MEW, "splash").holding("rocky-helmet")).withRival { it.copy(hp = hp ?: it.hp) }.play(move)
        val sixth = against("tackle").mine.stats.hp / 6
        assertEquals(listOf(sixth), against("tackle").taken(me, DamageSource.ITEM))
        assertEquals(listOf(Triple(foe, "rocky-helmet", false)), against("tackle").used)
        assertEquals(listOf(sixth, sixth), against("double-kick").taken(me, DamageSource.ITEM))
        assertEquals(listOf(sixth), against("tackle", hp = 1).taken(me, DamageSource.ITEM))
        // Only the first of the two hits lands
        assertEquals(listOf(sixth), against("double-kick", hp = 1).taken(me, DamageSource.ITEM))

        assertEquals(emptyList(), against("swift").used)
        assertEquals(emptyList(), against("tackle", able("magic-guard", SNORLAX, "tackle")).used)
        assertEquals(emptyList(), against("tackle", plain(SNORLAX, "tackle").holding("protective-pads")).used)
        val empty = duel(plain(SNORLAX, "tackle"), plain(MEW, "splash").holding("rocky-helmet"))
            .withPlayer { user -> user.copy(moves = user.moves.map { it.copy(pp = 0) }) }
        assertEquals(listOf(sixth), empty.play("tackle").taken(me, DamageSource.ITEM))
    }

    @Test
    fun `Rocky Helmet goes before Life Orb, which takes nothing from who it has knocked out`() {
        val state = duel(plain(SNORLAX, "tackle").holding("life-orb"), plain(MEW, "splash").holding("rocky-helmet"))
        assertEquals(listOf("rocky-helmet", "life-orb"), state.play("tackle").used.map { it.second })
        val weak = state.withPlayer { it.copy(hp = 1) }.play("tackle")
        assertEquals(listOf("rocky-helmet"), weak.used.map { it.second })
        assertEquals(Outcome.LOST, weak.state.outcome)
    }

    @Test
    fun `Heavy-Duty Boots step on nothing, though a Poison type still clears the Toxic Spikes`() {
        val all = arrayOf(Hazard.STEALTH_ROCK to 1, Hazard.SPIKES to 3, Hazard.TOXIC_SPIKES to 2)
        fun enter(second: NewPokemon): TurnResult {
            val state = teams(listOf(plain(SNORLAX, "splash"), second), listOf(plain(GEODUDE, "splash"))).on(me, *all)
            return BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        }
        val hurt = enter(plain(MEW, "splash"))
        assertEquals(2, hurt.all<Damage>().count { it.source == DamageSource.STEALTH_ROCK || it.source == DamageSource.SPIKES })
        assertEquals(1, hurt.all<StatusApplied>().size)
        val booted = enter(plain(MEW, "splash").holding("heavy-duty-boots"))
        assertEquals(booted.mine.stats.hp, booted.mine.hp)
        assertNull(booted.mine.status)
        assertEquals(emptyList(), booted.used)
        assertEquals(3, booted.state.side(me).hazards.size)

        val poison = enter(plain(88, "splash").holding("heavy-duty-boots"))
        assertEquals(listOf(HazardPhase.ABSORBED), poison.all<HazardChanged>().map { it.phase })
        assertEquals(poison.mine.stats.hp, poison.mine.hp)
    }

    @Test
    fun `Leftovers heals at the end of the turn before the seeds and the poison`() {
        val state = duel(plain(SNORLAX, "splash").holding("leftovers"))
        assertEquals(emptyList(), state.play("splash").used)
        val max = state.player.current.stats.hp
        val hurt = state.withPlayer { it.copy(hp = 100, status = Status.POISON, seeded = true) }.play("splash")
        assertEquals(listOf(Heal(me, max / 16, 100 + max / 16)), hurt.all<Heal>().filter { it.side == me })
        assertEquals(listOf(Triple(me, "leftovers", false)), hurt.used)
        assertEquals(listOf(DamageSource.LEECH_SEED, DamageSource.POISON), hurt.all<Damage>().map { it.source })
        assertTrue(hurt.events.indexOfFirst { it is Item } < hurt.events.indexOfFirst { it is Damage })
        // It never goes over the maximum
        assertEquals(max, state.withPlayer { it.copy(hp = max - 1) }.play("splash").mine.hp)
        // Enough to go through the poison
        val saved = state.withPlayer { it.copy(hp = 20, status = Status.POISON) }.play("splash")
        assertEquals(20 + max / 16 - max / 8, saved.mine.hp)
    }

    @Test
    fun `Black Sludge heals the Poison types and hurts the rest`() {
        val poison = duel(plain(88, "splash").holding("black-sludge")).withPlayer { it.copy(hp = 50) }.play("splash")
        assertEquals(50 + poison.mine.stats.hp / 16, poison.mine.hp)
        assertEquals(emptyList(), duel(plain(88, "splash").holding("black-sludge")).play("splash").used)

        val other = duel(plain(SNORLAX, "splash").holding("black-sludge")).play("splash")
        assertEquals(listOf(other.mine.stats.hp / 8), other.taken(me, DamageSource.OWN_ITEM))
        assertEquals(emptyList(), duel(able("magic-guard", SNORLAX, "splash").holding("black-sludge")).play("splash").used)

        val last = duel(plain(GEODUDE, "splash"), plain(SNORLAX, "splash").holding("black-sludge")).withRival { it.copy(hp = 1) }.play("splash")
        assertEquals(Outcome.WON, last.state.outcome)
        val replaced = pair(plain(GEODUDE, "splash"), plain(SNORLAX, "splash").holding("black-sludge")).withRival { it.copy(hp = 1) }.play("splash")
        assertEquals(1, replaced.state.rival.active)
        assertEquals(1, replaced.all<Fainted>().size)
    }

    @Test
    fun `nothing else happens once Black Sludge ends the battle`() {
        // The slower one falls last in its step, so there is nobody left to look at in it
        val state = duel(plain(charizard, "splash"), plain(SNORLAX, "splash").holding("black-sludge"))
            .withRival { it.copy(hp = 1) }
        val winners = listOf<(Combatant) -> Combatant>(
            { it.copy(hp = 50, aquaRing = true) },
            { it.copy(hp = 50, rooted = true) },
            { it.copy(hp = 50, seeded = true) },
        )
        for (winner in winners) {
            val last = state.withPlayer(winner).play("splash")
            assertEquals(BattleEvent.Ended(Outcome.WON), last.events.last())
            assertEquals(50, last.mine.hp - (last.mine.stats.hp - state.player.current.stats.hp))
        }
    }

    @Test
    fun `nor once the Life Orb of a Future Sight does`() {
        val seen = duel(plain(SNORLAX, "future-sight", "splash").holding("life-orb"), plain(MEW, "splash"))
            .play("future-sight").state.play("splash").state
        val last = seen.withPlayer { it.copy(hp = 1) }.withRival { it.copy(encored = Encored("splash", 1)) }.play("splash")
        assertEquals(1, last.taken(me, DamageSource.OWN_ITEM).size)
        assertEquals(BattleEvent.Ended(Outcome.LOST), last.events.last())
    }

    @Test
    fun `Weakness Policy raises both attacks by two after a super effective hit`() {
        fun hit(move: String, change: (Combatant) -> Combatant = { it }) =
            duel(plain(charizard, move), plain(SNORLAX, "splash").holding("weakness-policy")).withRival(change).play(move)
        val hit = hit("brick-break")
        assertEquals(listOf(Triple(foe, "weakness-policy", true)), hit.used)
        assertEquals(listOf(Stat.ATTACK to 2, Stat.SPECIAL_ATTACK to 2), hit.all<StatChanged>().map { it.stat to it.change })
        assertEquals(1, hit("double-kick").used.size)
        assertEquals(emptyList(), hit("tackle").used)
        assertEquals(emptyList(), hit("seismic-toss").used)
        assertEquals(emptyList(), hit("brick-break") { it.copy(hp = 1) }.used)
        val full = mapOf(Stat.ATTACK to 6, Stat.SPECIAL_ATTACK to 6)
        assertEquals(emptyList(), hit("brick-break") { it.copy(stages = full) }.used)
        assertEquals(1, hit("brick-break") { it.copy(stages = full - Stat.ATTACK) }.used.size)
    }

    private fun won(own: NewPokemon, rules: BattleRules = TRAINER, move: String = own.moves.first()) =
        duelWith(rules, own).withRival { it.copy(hp = 1) }.play(move)

    private fun duelWith(rules: BattleRules, own: NewPokemon) = teams(listOf(own), listOf(plain(GEODUDE, "splash")), rules)

    @Test
    fun `Lucky Egg gives half as much experience again to its holder`() {
        val usual = won(plain(SNORLAX, "tackle")).all<Experience>().single().amount
        val lucky = won(plain(SNORLAX, "tackle").holding("lucky-egg"))
        val formula = experienceFor(Pokedex.species(GEODUDE).baseExperience, 50, 50, ExperienceMultipliers(luckyEgg = 1.5))
        assertEquals(formula, lucky.all<Experience>().single().amount)
        assertTrue(formula > usual)
        assertEquals(emptyList(), lucky.used)
        // Not to the others of the team
        val other = teams(listOf(plain(SNORLAX, "tackle"), plain(MEW, "splash").holding("lucky-egg")), listOf(plain(GEODUDE, "splash")))
            .withRival { it.copy(hp = 1) }.play("tackle")
        assertEquals(usual, other.all<Experience>().single().amount)
    }

    @Test
    fun `Amulet Coin doubles the money, with that of Pay Day, and never the reputation`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        for (rules in listOf(TRAINER, wild)) {
            val usual = won(plain(SNORLAX, "pay-day"), rules).all<Rewards>().single()
            val coin = won(plain(SNORLAX, "pay-day").holding("amulet-coin"), rules)
            assertTrue(usual.money > 0)
            assertEquals(Rewards(usual.reputation, usual.money * 2), coin.all<Rewards>().single())
            assertEquals(emptyList(), coin.used)
        }
    }

    @Test
    fun `it counts once its holder has been out, even if it faints or leaves, and only for the player`() {
        val usual = won(plain(SNORLAX, "tackle")).all<Rewards>().single().money
        fun team(vararg own: NewPokemon) = teams(own.toList(), listOf(plain(GEODUDE, "tackle", "splash")))
        fun BattleState.finish() = withRival { it.copy(hp = 1) }.play("tackle").all<Rewards>().single().money
        val coin = plain(MEW, "splash").holding("amulet-coin")

        val never = team(plain(SNORLAX, "tackle"), coin)
        assertEquals(usual, never.finish())
        val fallen = team(coin, plain(SNORLAX, "tackle")).withPlayer { it.copy(hp = 1) }.play("splash", "tackle").state
        assertTrue(fallen.player.members[0].fainted)
        assertEquals(usual * 2, fallen.replace(1).state.reload().finish())
        // In and out again
        val into = BattleEngine.playTurn(never, Action.Switch(1), Action.UseMove("splash"), Unlucky()).state
        val out = BattleEngine.playTurn(into, Action.Switch(0), Action.UseMove("splash"), Unlucky()).state
        assertEquals(usual * 2, out.finish())
        // That of the rival is worth nothing
        val theirs = teams(listOf(plain(SNORLAX, "tackle")), listOf(plain(GEODUDE, "splash").holding("amulet-coin")))
        assertEquals(usual, theirs.finish())
    }

    @Test
    fun `Everstone keeps its holder from evolving until it goes up a level without it`() {
        fun young(item: String?, level: Int) = pokemon(CHARMANDER, level, "tackle", experience = Pokedex.experienceToNext(CHARMANDER, level, 0) - 1).holding(item)
        assertEquals(CHARMELEON, won(young(null, 15)).mine.pokemon.pokemonId)
        val kept = won(young("everstone", 15))
        assertEquals(CHARMANDER, kept.mine.pokemon.pokemonId)
        assertTrue(kept.mine.pokemon.level > 15)
        assertEquals(emptyList(), kept.used)
        assertEquals(CHARMELEON, won(young(null, 20)).mine.pokemon.pokemonId)
        // It is only for its holder
        val both = teams(listOf(young(null, 15), plain(MEW, "splash").holding("everstone")), listOf(plain(GEODUDE, "splash")))
            .withRival { it.copy(hp = 1) }.play("tackle")
        assertEquals(CHARMELEON, both.mine.pokemon.pokemonId)
    }

    @Test
    fun `the battles saved before these items still load`() {
        val saved = Json.encodeToString(pair(plain(SNORLAX, "tackle").holding("choice-band")))
        assertFalse("prizeDoubled" in saved)
        assertFalse("\"choice\"" in saved)
        assertNull(Json.decodeFromString<BattleState>(saved).player.current.tiedTo)
        // The coin of who was already out counts from the next turn
        val coin = Json.decodeFromString<BattleState>(Json.encodeToString(duel(plain(SNORLAX, "tackle").holding("amulet-coin"))))
        assertTrue(coin.play("tackle").state.prizeDoubled)
    }
}
