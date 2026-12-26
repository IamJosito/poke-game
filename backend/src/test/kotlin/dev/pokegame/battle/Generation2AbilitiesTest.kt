package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.MoveUsed
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Those that come with the Pokémon of generation 2, which has none on yet */
internal val GENERATION_2 = setOf(
    "contrary", "drizzle", "honey-gather", "huge-power", "light-metal", "magic-bounce", "magma-armor", "moody", "pickpocket",
    "plus", "prankster", "sand-stream", "sap-sipper", "shadow-tag", "speed-boost", "suction-cups", "super-luck", "telepathy",
)

/** Always hits, never critical, with every stat of Moody the first one there is */
private const val FIRST = 0

class Generation2AbilitiesTest : DuelTest() {
    private fun NewPokemon.holding(item: String?) = copy(heldItem = item)

    private fun TurnResult.abilities(side: SideId? = null) =
        all<Ability>().filter { side == null || it.side == side }.map { it.ability }

    private fun TurnResult.lost(side: SideId) = lostTo(DamageSource.MOVE).filter { it.side == side }.sumOf { it.amount }

    private fun BattleState.dark(side: SideId): BattleState {
        val change = { it: Combatant -> it.retyped(listOf("dark")) }
        return if (side == me) withPlayer(change) else withRival(change)
    }

    /** The first one to use a move in the turn */
    private fun TurnResult.first() = all<MoveUsed>().first().side

    @Test
    fun `the 18 are registered, and the two for doubles and for after the battle do nothing`() {
        assertEquals(18, GENERATION_2.size)
        assertEquals(emptySet(), GENERATION_2 - ABILITIES.keys)
        assertEquals(setOf("honey-gather", "telepathy"), WITHOUT_EFFECT intersect GENERATION_2)
        for (idle in listOf("honey-gather", "telepathy", "plus")) {
            fun of(ability: String) = duel(able(ability, SNORLAX, "body-slam"), able(ability, GEODUDE, "tackle"))
            val result = of(idle).play("body-slam", "tackle")
            assertEquals(emptyList(), result.abilities(), idle)
            assertEquals(of(NO_ABILITY).play("body-slam", "tackle").events, result.events, idle)
        }
    }

    @Test
    fun `Plus still counts for Gear Up`() {
        val result = duel(able("plus", SNORLAX, "gear-up")).play("gear-up")
        assertEquals(mapOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1), result.mine.stages)
    }

    // As it comes out

    @Test
    fun `Drizzle and Sand Stream bring their weather, but not what there already is nor over an extreme one`() {
        for ((ability, weather) in listOf("drizzle" to Weather.RAIN, "sand-stream" to Weather.SANDSTORM)) {
            val out = BattleEngine.start(listOf(able(ability, SNORLAX, "splash")), listOf(plain(GEODUDE, "splash")), TRAINER, Unlucky())
            assertEquals(listOf(ability), out.abilities())
            assertEquals(WeatherState(weather, 5), out.state.weather)
            val both = BattleEngine.start(listOf(able(ability, SNORLAX, "splash")), listOf(able(ability, GEODUDE, "splash")), TRAINER, Unlucky())
            assertEquals(1, both.abilities().size)
            val extreme = BattleEngine.start(listOf(able(ability, GEODUDE, "splash")), listOf(able("desolate-land", charizard, "splash")), TRAINER, Unlucky())
            assertEquals(listOf("desolate-land"), extreme.abilities())
        }
    }

    @Test
    fun `Shadow Tag keeps the other one there, but for the Ghosts and those that have it too`() {
        fun trapped(foe: NewPokemon, change: (Combatant) -> Combatant = { it }) =
            teams(listOf(foe, plain(SNORLAX, "splash")), listOf(able("shadow-tag", GEODUDE, "splash"))).withPlayer(change).trapped(me)
        assertTrue(trapped(plain(charizard, "splash")))
        assertFalse(trapped(plain(GASTLY, "splash")))
        assertFalse(trapped(able("shadow-tag", charizard, "splash")))
        // Its own one does not work
        assertTrue(trapped(able("shadow-tag", charizard, "splash")) { it.copy(abilityGone = true) })
        assertFalse(trapped(plain(charizard, "splash").holding("shed-shell")))

        val out = BattleEngine.start(listOf(plain(charizard, "splash")), listOf(able("shadow-tag", GEODUDE, "splash")), TRAINER, Unlucky())
        assertEquals(listOf(Ability(foe, GEODUDE, "shadow-tag"), Message(MessageKey.TRAPPED, me)), out.events)
        val suppressed = teams(listOf(able("neutralizing-gas", charizard, "splash"), plain(SNORLAX, "splash")), listOf(able("shadow-tag", GEODUDE, "splash")))
        assertFalse(suppressed.trapped(me))
    }

    @Test
    fun `from Shadow Tag one can only flee with Run Away or being a Ghost, and still leave with a move`() {
        val wild = BattleRules(OpponentKind.WILD, canFlee = true)
        fun blocked(foe: NewPokemon) = teams(listOf(foe), listOf(able("shadow-tag", GEODUDE, "splash")), wild).fleeBlocked()
        assertTrue(blocked(plain(charizard, "splash")))
        assertFalse(blocked(able("run-away", charizard, "splash")))
        assertFalse(blocked(plain(GASTLY, "splash")))

        val state = teams(listOf(plain(charizard, "u-turn"), plain(SNORLAX, "splash")), listOf(able("shadow-tag", GEODUDE, "splash")))
        assertEquals(Phase.REPLACING, state.play("u-turn").state.phase)
    }

    @Test
    fun `in a versus battle nobody is told that the other one is trapped`() {
        val state = teams(
            listOf(able("shadow-tag", GEODUDE, "splash")),
            listOf(plain(charizard, "splash"), plain(SNORLAX, "splash")),
            versusRules(experience = false),
        )
        assertFalse(state.viewFor(me).rival.members.first().trapped)
        assertTrue(state.viewFor(foe).player.members.first().trapped)
        assertFalse(BattleEngine.allows(state, foe, Action.Switch(1)))
    }

    // Stats

    @Test
    fun `Contrary turns round what it does to itself and what is done to it`() {
        val storm = duel(able("contrary", charizard, "leaf-storm"), plain(SNORLAX, "splash")).play("leaf-storm", random = Always(50))
        assertEquals(mapOf(Stat.SPECIAL_ATTACK to 2), storm.mine.stages)
        assertEquals(-2, duel(able("contrary", charizard, "swords-dance")).play("swords-dance").mine.stage(Stat.ATTACK))
        val growled = duel(plain(charizard, "growl"), able("contrary", SNORLAX, "splash")).play("growl")
        assertEquals(1, growled.theirs.stage(Stat.ATTACK))
        // It is seen by the stats alone, as in the games
        assertEquals(emptyList(), growled.abilities())
        assertEquals(1, duel(able("intimidate", charizard, "splash"), able("contrary", SNORLAX, "splash")).rival.current.stage(Stat.ATTACK))
        assertEquals(-6, duel(able("contrary", charizard, "belly-drum")).play("belly-drum").mine.stage(Stat.ATTACK))
    }

    @Test
    fun `Mold Breaker goes through Contrary, and neither copying nor swapping stages looks at it`() {
        val broken = duel(able("mold-breaker", charizard, "growl"), able("contrary", SNORLAX, "splash")).play("growl")
        assertEquals(-1, broken.theirs.stage(Stat.ATTACK))
        val copied = duel(able("contrary", charizard, "psych-up")).withRival { it.copy(stages = mapOf(Stat.SPEED to 2)) }.play("psych-up")
        assertEquals(mapOf(Stat.SPEED to 2), copied.mine.stages)
        val gone = duel(able("contrary", charizard, "swords-dance")).withPlayer { it.copy(abilityGone = true) }.play("swords-dance")
        assertEquals(2, gone.mine.stage(Stat.ATTACK))
    }

    @Test
    fun `what a Contrary would lose gets past Mist, and the moves that need some change work with it`() {
        val misty = duel(plain(charizard, "growl"), able("contrary", SNORLAX, "splash"))
            .copy(sides = mapOf(foe to SideState(barriers = mapOf(Barrier.MIST to 3)))).play("growl")
        assertEquals(1, misty.theirs.stage(Stat.ATTACK))

        val shot = teams(listOf(plain(charizard, "parting-shot"), plain(SNORLAX, "splash")), listOf(able("contrary", GEODUDE, "splash"))).play("parting-shot")
        assertEquals(mapOf(Stat.ATTACK to 1, Stat.SPECIAL_ATTACK to 1), shot.theirs.stages)
        assertEquals(Phase.REPLACING, shot.state.phase)
        val sap = duel(plain(charizard, "strength-sap"), able("contrary", SNORLAX, "splash")).play("strength-sap")
        assertFalse(sap.failed())
        // It could still go down, so it does something at the top
        val top = duel(able("contrary", charizard, "autotomize")).withPlayer { it.copy(stages = mapOf(Stat.SPEED to 6)) }.play("autotomize")
        assertEquals(4, top.mine.stage(Stat.SPEED))
        val bottom = duel(able("contrary", charizard, "autotomize")).withPlayer { it.copy(stages = mapOf(Stat.SPEED to -6)) }.play("autotomize")
        assertTrue(bottom.failed())
    }

    @Test
    fun `Stockpile gives back to a Contrary what it had taken`() {
        val stored = duel(able("contrary", charizard, "stockpile", "swallow")).play("stockpile")
        assertEquals(mapOf(Stat.DEFENSE to -1, Stat.SPECIAL_DEFENSE to -1), stored.mine.stages)
        val spent = stored.state.withPlayer { it.copy(hp = 10) }.play("swallow")
        assertEquals(0, spent.mine.stage(Stat.DEFENSE))
        val floor = duel(able("contrary", charizard, "stockpile")).withPlayer { it.copy(stages = mapOf(Stat.DEFENSE to -6)) }.play("stockpile")
        assertEquals(setOf(Stat.SPECIAL_DEFENSE), floor.mine.stockpileRaises.keys)
    }

    @Test
    fun `Speed Boost goes off at the end of each turn but that in which it comes out, and up to its limit`() {
        val once = duel(able("speed-boost", SNORLAX, "splash")).play("splash")
        assertEquals(listOf("speed-boost"), once.abilities())
        assertEquals(1, once.mine.stage(Stat.SPEED))
        assertEquals(2, once.state.play("splash").mine.stage(Stat.SPEED))
        val full = duel(able("speed-boost", SNORLAX, "splash")).withPlayer { it.copy(stages = mapOf(Stat.SPEED to 6)) }.play("splash")
        assertEquals(emptyList(), full.abilities())
        assertEquals(emptyList(), duel(able("speed-boost", SNORLAX, "splash")).withPlayer { it.copy(abilityGone = true) }.play("splash").abilities())

        val state = teams(listOf(plain(charizard, "splash"), able("speed-boost", SNORLAX, "splash")), listOf(plain(GEODUDE, "splash")))
        val switched = BattleEngine.playTurn(state, Action.Switch(1), Action.UseMove("splash"), Unlucky())
        assertEquals(emptyList(), switched.abilities())
        assertEquals(listOf("speed-boost"), switched.state.play("splash").abilities())
    }

    @Test
    fun `one that comes out in a turn stopped halfway does not speed up in it either`() {
        val state = teams(
            listOf(plain(GEODUDE, "u-turn"), plain(SNORLAX, "splash")),
            listOf(plain(charizard, "splash"), able("speed-boost", RATTATA, "splash")),
        )
        val stopped = BattleEngine.playTurn(state, Action.UseMove("u-turn"), Action.Switch(1), Unlucky())
        assertEquals(Phase.REPLACING, stopped.state.phase)
        assertEquals(setOf(foe), stopped.state.arrived)
        val result = BattleEngine.replace(stopped.state, 1, Unlucky())
        assertEquals(Phase.CHOOSING, result.state.phase)
        assertEquals(emptyList(), result.abilities())
        assertEquals(1, result.state.play("splash").theirs.stage(Stat.SPEED))
        assertEquals(setOf(me), stopped.state.mirrored().arrived)
    }

    @Test
    fun `Moody raises one stat by two and lowers another one, never accuracy nor evasion`() {
        val turn = duel(able("moody", SNORLAX, "splash")).play("splash", random = Always(FIRST))
        assertEquals(listOf("moody"), turn.abilities())
        assertEquals(mapOf(Stat.ATTACK to 2, Stat.DEFENSE to -1), turn.mine.stages)

        var state = duel(able("moody", SNORLAX, "splash"))
        val random = Random(3)
        repeat(30) {
            val result = state.play("splash", random = random)
            val changes = result.all<StatChanged>()
            assertEquals(changes.size, changes.map { it.stat }.toSet().size)
            assertTrue(changes.none { it.stat == Stat.ACCURACY || it.stat == Stat.EVASION })
            assertTrue(changes.all { it.change in listOf(-1, 1, 2) }, "$changes")
            state = result.state
        }
        // With nothing left to raise, it only lowers
        val five = (Stat.entries - Stat.ACCURACY - Stat.EVASION).associateWith { 6 }
        val full = duel(able("moody", SNORLAX, "splash")).withPlayer { it.copy(stages = five) }.play("splash")
        assertEquals(listOf(-1), full.all<StatChanged>().map { it.change })
    }

    // The damage

    @Test
    fun `Huge Power doubles the physical hits alone`() {
        fun dealt(ability: String, move: String) = duel(able(ability, charizard, move), plain(SNORLAX, "splash")).play(move).lost(foe)
        val strength = dealt(NO_ABILITY, "strength")
        assertTrue(strength > 0)
        assertTrue(dealt("huge-power", "strength") in 2 * strength - 2..2 * strength)
        for (move in listOf("swift", "body-press", "seismic-toss")) {
            assertEquals(dealt(NO_ABILITY, move), dealt("huge-power", move), move)
        }
        // It hurts itself as hard as ever
        fun confused(ability: String) = duel(able(ability, SNORLAX, "tackle")).withPlayer { it.copy(confusion = 5) }
            .play("tackle", random = Lucky()).lostTo(DamageSource.CONFUSION).sumOf { it.amount }
        assertTrue(confused(NO_ABILITY) > 0)
        assertEquals(confused(NO_ABILITY), confused("huge-power"))
    }

    @Test
    fun `Super Luck makes the critical hits more likely, but not through armor`() {
        // The usual odds are 1 out of 24, and those of the next stage 1 out of 8
        fun critical(ability: String, armor: String = NO_ABILITY) =
            duel(able(ability, charizard, "strength"), able(armor, SNORLAX, "splash")).play("strength", random = Draws(8, 0)).all<BattleEvent.Critical>().size
        assertEquals(1, critical("super-luck"))
        assertEquals(0, critical(NO_ABILITY))
        assertEquals(0, critical("super-luck", "shell-armor"))
    }

    @Test
    fun `Light Metal halves the weight, unless a Mold Breaker looks at it`() {
        val light = duel(able("light-metal", SNORLAX, "splash")).player.current
        val full = Pokedex.species(SNORLAX).weight
        assertEquals(full / 2, light.weightFor(duel(plain(charizard, "splash")).player.current))
        assertEquals(full, light.weightFor(duel(able("mold-breaker", charizard, "splash")).player.current))
    }

    // Being hit

    @Test
    fun `Sap Sipper takes the moves of Grass in, also those that do no damage`() {
        for (move in listOf("razor-leaf", "leech-seed", "spore")) {
            val result = duel(plain(charizard, move), able("sap-sipper", SNORLAX, "splash")).play(move, random = Always(50))
            assertEquals(listOf("sap-sipper"), result.abilities(), move)
            assertEquals(mapOf(Stat.ATTACK to 1), result.theirs.stages, move)
            assertEquals(result.theirs.stats.hp, result.theirs.hp, move)
            assertFalse(result.theirs.seeded)
            assertNull(result.theirs.status)
        }
        val behind = duel(plain(charizard, "razor-leaf"), able("sap-sipper", SNORLAX, "splash")).withRival { it.copy(substitute = 20) }.play("razor-leaf", random = Always(50))
        assertEquals(1, behind.theirs.stage(Stat.ATTACK))
        val full = duel(plain(charizard, "razor-leaf"), able("sap-sipper", SNORLAX, "splash"))
            .withRival { it.copy(stages = mapOf(Stat.ATTACK to 6)) }.play("razor-leaf", random = Always(50))
        assertEquals(listOf(MessageKey.NO_EFFECT), full.told(foe) - MessageKey.FAILED)
        assertEquals(0, full.lost(foe))
        val broken = duel(able("mold-breaker", charizard, "razor-leaf"), able("sap-sipper", SNORLAX, "splash")).play("razor-leaf", random = Always(50))
        assertTrue(broken.lost(foe) > 0)
        assertEquals(0, broken.theirs.stage(Stat.ATTACK))
        // Its own ones are for it to use
        assertEquals(emptyList(), duel(able("sap-sipper", charizard, "synthesis")).withPlayer { it.copy(hp = 1) }.play("synthesis").abilities())
    }

    @Test
    fun `Magma Armor cannot be frozen, and thaws who gets it`() {
        fun frozen(ability: String, attacker: String = NO_ABILITY) =
            duel(able(attacker, charizard, "ice-beam"), able(ability, SNORLAX, "splash")).play("ice-beam", random = Lucky())
                .all<BattleEvent.StatusApplied>().map { it.status }
        assertEquals(listOf(Status.FREEZE), frozen(NO_ABILITY))
        assertEquals(emptyList(), frozen("magma-armor"))
        assertEquals(listOf(Status.FREEZE), frozen("magma-armor", "mold-breaker"))
        val given = duel(able("magma-armor", charizard, "entrainment"), plain(SNORLAX, "splash"))
            .withRival { it.copy(status = Status.FREEZE) }.play("entrainment")
        assertNull(given.theirs.status)
        assertEquals("magma-armor", given.theirs.ability)
    }

    @Test
    fun `Pickpocket takes what the one that touches it holds, once and with its hands empty`() {
        fun hit(
            move: String = "tackle",
            item: String? = "charcoal",
            own: String? = null,
            attacker: String = NO_ABILITY,
            change: (Combatant) -> Combatant = { it },
        ) = duel(able(attacker, charizard, move).holding(item), able("pickpocket", SNORLAX, "splash").holding(own)).withRival(change).play(move)

        val stolen = hit()
        assertEquals(
            listOf(Ability(foe, SNORLAX, "pickpocket"), ItemMoved(foe, SNORLAX, "charcoal", ItemFate.STOLEN, me)),
            stolen.events.filter { it is Ability || it is ItemMoved },
        )
        assertEquals("charcoal", stolen.theirs.heldItem)
        assertNull(stolen.mine.heldItem)
        assertEquals(1, hit("double-kick").abilities().size)
        // Not even the pads keep it off
        assertEquals("protective-pads", hit(item = "protective-pads").theirs.heldItem)

        for (result in listOf(
            hit("swift"), hit(item = null), hit(own = "leftovers"),
            hit { it.copy(hp = 1) }, hit { it.copy(substitute = 100) }, hit { it.copy(abilityGone = true) },
            // Sheer Force gives it up along with what the move does
            hit("fire-punch", attacker = "sheer-force"),
        )) assertEquals(emptyList(), result.abilities())

        val sticky = hit(attacker = "sticky-hold")
        assertEquals(listOf("sticky-hold"), sticky.abilities())
        assertEquals("charcoal", sticky.mine.heldItem)
    }

    @Test
    fun `Pickpocket takes a Life Orb before it hurts, and nothing if one of the two is on its way out`() {
        val orb = duel(plain(charizard, "tackle").holding("life-orb"), able("pickpocket", SNORLAX, "splash")).play("tackle")
        assertEquals("life-orb", orb.theirs.heldItem)
        assertEquals(emptyList(), orb.lostTo(DamageSource.OWN_ITEM))
        val state = teams(
            listOf(plain(charizard, "dragon-tail", "tackle").holding("charcoal")),
            listOf(able("pickpocket", SNORLAX, "splash"), plain(GEODUDE, "splash")),
        )
        assertEquals(emptyList(), state.play("dragon-tail", random = Always(50)).abilities())
        val ejected = state.withRival { it.copy(heldItem = "eject-button") }.play("tackle")
        assertEquals("charcoal", ejected.mine.heldItem)
        // Nor to who goes back by itself, before it does
        val turned = teams(
            listOf(plain(charizard, "u-turn").holding("charcoal"), plain(RATTATA, "splash")),
            listOf(able("pickpocket", SNORLAX, "splash")),
        ).play("u-turn")
        assertEquals("charcoal", turned.theirs.heldItem)
        assertEquals(Phase.REPLACING, turned.state.phase)
    }

    @Test
    fun `in a versus battle both get to know what Pickpocket has taken`() {
        val state = teams(
            listOf(plain(charizard, "tackle").holding("charcoal")),
            listOf(able("pickpocket", SNORLAX, "splash")),
            versusRules(experience = false),
        )
        assertNull(state.viewFor(foe).rival.members.first().heldItem)
        val result = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("tackle"), foe to Action.UseMove("splash")), Unlucky())
        assertEquals("charcoal", result.state.viewFor(me).rival.members.first().heldItem)
        assertTrue(result.events.viewFor(foe).any { it is ItemMoved && it.side == me && it.emptied == foe })
    }

    // Leaving

    @Test
    fun `Suction Cups holds on against the moves that drive it out, and they still hurt`() {
        fun against(move: String, attacker: String = NO_ABILITY, change: (Combatant) -> Combatant = { it }) = teams(
            listOf(able(attacker, charizard, move)),
            listOf(able("suction-cups", SNORLAX, "splash"), plain(GEODUDE, "splash")),
        ).withRival(change).play(move, random = Always(50))
        for (move in listOf("roar", "whirlwind", "dragon-tail", "circle-throw")) {
            val held = against(move)
            assertEquals(0, held.state.rival.active, move)
            assertEquals(listOf("suction-cups"), held.abilities(), move)
            assertTrue(MessageKey.ANCHORED in held.told(foe), move)
            assertEquals(MoveFlags.makesContact(move), held.lost(foe) > 0, move)
            assertEquals(1, against(move, "mold-breaker").state.rival.active, move)
            assertEquals(1, against(move) { it.copy(abilityGone = true) }.state.rival.active, move)
        }
        val wild = teams(
            listOf(plain(charizard, "roar")),
            listOf(able("suction-cups", SNORLAX, "splash")),
            BattleRules(OpponentKind.WILD, canFlee = true),
        ).play("roar")
        assertNull(wild.state.outcome)
    }

    @Test
    fun `Suction Cups holds on against a Red Card, and leaves by itself`() {
        fun carded(ability: String, card: String = NO_ABILITY) = teams(
            listOf(able(ability, charizard, "tackle").holding("life-orb"), plain(RATTATA, "splash")),
            listOf(able(card, SNORLAX, "splash").holding("red-card")),
        ).play("tackle")
        assertEquals(1, carded(NO_ABILITY).state.player.active)
        // It is not the move of the other one that does it, so its Mold Breaker is of no use
        for (card in listOf(NO_ABILITY, "mold-breaker")) {
            val held = carded("suction-cups", card)
            assertEquals(0, held.state.player.active)
            assertNull(held.theirs.heldItem)
            // It stays, so it pays for its own item
            assertEquals(1, held.lostTo(DamageSource.OWN_ITEM).size)
        }
        val button = teams(
            listOf(plain(charizard, "tackle")),
            listOf(able("suction-cups", SNORLAX, "splash").holding("eject-button"), plain(GEODUDE, "splash")),
        ).play("tackle")
        assertEquals(1, button.state.rival.active)
    }

    // Giving back, and going before

    @Test
    fun `Magic Bounce gives the status moves back, only once`() {
        val growl = duel(plain(charizard, "growl"), able("magic-bounce", SNORLAX, "splash")).play("growl")
        assertEquals(-1, growl.mine.stage(Stat.ATTACK))
        assertEquals(0, growl.theirs.stage(Stat.ATTACK))
        assertEquals(
            listOf(
                MoveUsed(me, "growl"),
                Ability(foe, SNORLAX, "magic-bounce"),
                Message(MessageKey.GIVEN_BACK, foe, move = "growl"),
                MoveUsed(foe, "growl", called = true),
                StatChanged(me, Stat.ATTACK, -1, -1),
            ),
            growl.events.take(5),
        )
        assertFalse(growl.mine.lastFailed)
        val both = duel(able("magic-bounce", charizard, "growl"), able("magic-bounce", SNORLAX, "splash")).play("growl")
        assertEquals(listOf("magic-bounce"), both.abilities())
        assertEquals(-1, both.mine.stage(Stat.ATTACK))
        val coated = duel(plain(charizard, "growl"), able("magic-bounce", SNORLAX, "magic-coat")).play("growl", "magic-coat")
        assertEquals(emptyList(), coated.abilities())
        assertEquals(-1, coated.mine.stage(Stat.ATTACK))
    }

    @Test
    fun `Magic Bounce also gives back the hazards, and from behind a Substitute`() {
        val spikes = duel(plain(charizard, "spikes"), able("magic-bounce", SNORLAX, "splash")).play("spikes")
        assertEquals(mapOf(Hazard.SPIKES to 1), spikes.state.side(me).hazards)
        assertTrue(spikes.state.side(foe).hazards.isEmpty())
        val behind = duel(plain(charizard, "thunder-wave"), able("magic-bounce", SNORLAX, "splash")).withRival { it.copy(substitute = 20) }
            .play("thunder-wave", random = Always(50))
        assertEquals(Status.PARALYSIS, behind.mine.status)
    }

    @Test
    fun `Magic Bounce lets through the rest, what a Mold Breaker uses, and all of it while it is guarded or out of reach`() {
        fun against(move: String, ability: String = NO_ABILITY) = duel(able(ability, charizard, move), able("magic-bounce", SNORLAX, "splash", "protect"))
        assertTrue(against("tackle").play("tackle").lost(foe) > 0)
        assertEquals(emptyList(), against("swords-dance").play("swords-dance").abilities())
        val broken = against("growl", "mold-breaker").play("growl")
        assertEquals(-1, broken.theirs.stage(Stat.ATTACK))
        assertEquals(1, against("spikes", "mold-breaker").play("spikes").state.side(foe).hazards[Hazard.SPIKES])
        val away = against("spikes").withRival { it.copy(lock = Lock(LockKind.CHARGE, "dig")) }.play("spikes")
        assertEquals(1, away.state.side(foe).hazards[Hazard.SPIKES])
        assertTrue("magic-bounce" !in away.abilities())
        val guarded = duel(plain(GEODUDE, "growl"), able("magic-bounce", SNORLAX, "protect")).play("growl", "protect")
        assertEquals(emptyList(), guarded.abilities())
        assertEquals(0, guarded.mine.stage(Stat.ATTACK))
    }

    @Test
    fun `Prankster makes the status moves go first, and only those`() {
        fun first(ability: String, move: String) = duel(able(ability, GEODUDE, move), plain(charizard, "tackle")).play(move, "tackle").first()
        assertEquals(me, first("prankster", "growl"))
        assertEquals(foe, first(NO_ABILITY, "growl"))
        assertEquals(foe, first("prankster", "tackle"))
        val gone = duel(able("prankster", GEODUDE, "growl"), plain(charizard, "tackle")).withPlayer { it.copy(suppressed = true) }
        assertEquals(foe, gone.play("growl", "tackle").first())
    }

    @Test
    fun `what a Prankster has hurried does nothing to a Dark type, without telling why`() {
        fun growl(ability: String, move: String = "growl") = duel(able(ability, SNORLAX, move), plain(GEODUDE, "splash")).dark(foe).play(move)
        val seen = growl("prankster")
        assertEquals(0, seen.theirs.stage(Stat.ATTACK))
        assertTrue(MessageKey.NO_EFFECT in seen.told(foe))
        assertEquals(emptyList(), seen.abilities())
        assertEquals(-1, growl(NO_ABILITY).theirs.stage(Stat.ATTACK))
        // Neither what is for itself nor what is laid on the field is for the one in front
        assertEquals(2, growl("prankster", "swords-dance").mine.stage(Stat.ATTACK))
        assertEquals(1, growl("prankster", "spikes").state.side(foe).hazards[Hazard.SPIKES])
        assertTrue(growl("prankster", "tackle").lost(foe) > 0)
    }

    @Test
    fun `an attack that a status move of a Prankster calls does nothing to a Dark type either`() {
        fun natural(ability: String) = duel(able(ability, SNORLAX, "nature-power"), plain(GEODUDE, "splash")).dark(foe).play("nature-power")
        assertTrue(natural(NO_ABILITY).lost(foe) > 0)
        val seen = natural("prankster")
        assertEquals(0, seen.lost(foe))
        // Nothing of it is left for the next turn
        assertEquals(1, seen.state.withPlayer { it.copy(abilityOverride = NO_ABILITY) }.play("nature-power").lostTo(DamageSource.MOVE).size)
    }

    @Test
    fun `made to repeat a status move with an Encore, a Prankster that had chosen an attack does reach a Dark type`() {
        fun repeating(move: String, chosen: String) = duel(able("prankster", SNORLAX, "growl", "tackle"), plain(GEODUDE, "splash")).dark(foe)
            .withPlayer { it.copy(encored = Encored(move, 3)) }
            .let { state -> BattleTurn(state, Unlucky()).apply { useMove(me, chosen) }.state.rival.current }
        assertEquals(-1, repeating("growl", "tackle").stage(Stat.ATTACK))
        assertEquals(0, repeating("growl", "growl").stage(Stat.ATTACK))
    }

    @Test
    fun `Quick Guard and Psychic Terrain stop what a Prankster hurries, and what is given back to it does work`() {
        val guarded = duel(able("prankster", GEODUDE, "growl"), plain(charizard, "quick-guard")).play("growl", "quick-guard")
        assertTrue(MessageKey.QUICK_GUARD_HELD in guarded.told(foe))
        val terrain = duel(able("prankster", charizard, "growl"), plain(SNORLAX, "splash"))
            .copy(terrain = TerrainState(Terrain.PSYCHIC, 4)).play("growl")
        assertTrue(terrain.failed())
        assertEquals(0, terrain.theirs.stage(Stat.ATTACK))
        val back = duel(able("prankster", SNORLAX, "growl"), able("magic-bounce", GEODUDE, "splash")).dark(me).play("growl")
        assertEquals(-1, back.mine.stage(Stat.ATTACK))
    }

    // Copying and changing them

    @Test
    fun `Trace and Skill Swap take them, and they work from then on`() {
        val traced = duel(able("trace", charizard, "splash"), able("speed-boost", SNORLAX, "splash")).play("splash")
        assertEquals("speed-boost", traced.mine.ability)
        assertEquals(1, traced.mine.stage(Stat.SPEED))
        val swapped = duel(plain(charizard, "skill-swap"), able("contrary", SNORLAX, "swords-dance"))
            .withPlayer { it.copy(abilityOverride = "blaze") }.play("skill-swap", "swords-dance")
        assertEquals("contrary", swapped.mine.ability)
        assertEquals(2, swapped.theirs.stage(Stat.ATTACK))
    }

    // The rival

    private fun BattleState.at(difficulty: Difficulty) = copy(rules = rules.copy(difficulty = difficulty))

    /** The moves a thoughtful rival, which has already seen the ability in front, goes for in many tries */
    private fun choices(state: BattleState, difficulty: Difficulty = Difficulty.HARD) =
        (1..60).map { (BattleAi.action(state.read().at(difficulty), Random(it)) as Action.UseMove).move }.toSet()

    @Test
    fun `the rival does not use what would be given back, taken in or of no use`() {
        fun against(ability: String, vararg moves: String) = duel(able(ability, SNORLAX, "tackle"), plain(GEODUDE, *moves))
        assertEquals(setOf("tackle"), choices(against("magic-bounce", "thunder-wave", "spikes", "tackle")))
        assertTrue("thunder-wave" in choices(against(NO_ABILITY, "thunder-wave", "tackle")))
        fun squirtle(ability: String) = duel(able(ability, SQUIRTLE, "tackle"), plain(RATTATA, "energy-ball", "leech-seed", "tackle"))
        assertEquals(setOf("tackle"), choices(squirtle("sap-sipper")))
        assertTrue("energy-ball" in choices(squirtle(NO_ABILITY)))
        assertEquals(setOf("tackle"), choices(against("contrary", "growl", "tackle")))
        assertTrue("growl" in choices(against(NO_ABILITY, "growl", "tackle")))
        assertTrue(pointless(against("sap-sipper", "leech-seed"), Pokedex.move("leech-seed")))
        // Its own Mold Breaker goes through them
        val breaker = duel(able("magic-bounce", SNORLAX, "tackle"), able("mold-breaker", GEODUDE, "thunder-wave", "tackle"))
        assertTrue("thunder-wave" in choices(breaker))
    }

    @Test
    fun `the rival does not feed the abilities that take a type in, with attacks nor with statuses`() {
        fun against(ability: String, own: String, vararg moves: String) = duel(able(ability, SNORLAX, "tackle"), able(own, PIKACHU, *moves))
        val taken = listOf(
            Triple("volt-absorb", "thunderbolt", "thunder-wave"), Triple("lightning-rod", "thunderbolt", "thunder-wave"),
            Triple("water-absorb", "surf", "soak"), Triple("dry-skin", "surf", "soak"),
            Triple("flash-fire", "flamethrower", "will-o-wisp"),
        )
        for ((ability, attack, status) in taken) {
            assertEquals(setOf("tackle"), choices(against(ability, NO_ABILITY, attack, status, "tackle")), ability)
            assertTrue(attack in choices(against(NO_ABILITY, NO_ABILITY, attack, "tackle")), attack)
            assertTrue(attack in choices(against(ability, "mold-breaker", attack, "tackle")), ability)
            assertTrue(pointless(against(ability, NO_ABILITY, status), Pokedex.move(status)), status)
            assertFalse(pointless(against(ability, "mold-breaker", status), Pokedex.move(status)), status)
        }
    }

    @Test
    fun `the rival does not try to drive out a Suction Cups`() {
        fun state(ability: String, own: String = NO_ABILITY) =
            teams(listOf(able(ability, SNORLAX, "tackle"), plain(RATTATA, "tackle")), listOf(able(own, GEODUDE, "roar", "tackle")))
        assertTrue(pointless(state("suction-cups"), Pokedex.move("roar")))
        assertFalse(pointless(state(NO_ABILITY), Pokedex.move("roar")))
        assertFalse(pointless(state("suction-cups", "mold-breaker"), Pokedex.move("roar")))
    }

    @Test
    fun `the rival with Contrary leaves what raises its stats, and looks for what lowers them`() {
        fun of(ability: String, vararg moves: String) = duel(plain(SNORLAX, "tackle"), able(ability, charizard, *moves))
        for (move in listOf("swords-dance", "belly-drum", "autotomize", "shell-smash", "acupressure")) {
            assertTrue(pointless(of("contrary", move), Pokedex.move(move)), move)
            assertFalse(pointless(of(NO_ABILITY, move), Pokedex.move(move)), move)
        }
        val storm = Pokedex.move("overheat")
        assertTrue(leavesMore(of("contrary", "overheat"), storm))
        assertFalse(leavesMore(of(NO_ABILITY, "overheat"), storm))
        val items = suitableItems(able("contrary", charizard, "overheat", "tackle"))
        assertTrue("white-herb" !in items && "salac-berry" !in items)
        assertTrue("white-herb" in suitableItems(plain(charizard, "overheat", "tackle")))
        assertTrue("scope-lens" in suitableItems(able("super-luck", charizard, "strength")))
    }

    @Test
    fun `the rival with Prankster counts on going first, but not against a Dark type nor on Psychic Terrain`() {
        fun of(ability: String, move: String) = duel(plain(charizard, "tackle"), able(ability, GEODUDE, move))
        fun BattleState.useless(move: String) =
            pointless(this, Pokedex.move(move).usedBy(rival.current, player.current, conditions()))
        assertFalse(of("prankster", "me-first").useless("me-first"))
        assertTrue(of(NO_ABILITY, "me-first").useless("me-first"))
        assertFalse(of("prankster", "growl").useless("growl"))
        assertTrue(of("prankster", "growl").dark(me).useless("growl"))
        assertFalse(of("prankster", "spikes").dark(me).copy(player = teams(listOf(plain(6, "tackle"), plain(4, "tackle")), listOf(plain(4, "tackle"))).player).useless("spikes"))
        val snorlax = duel(plain(SNORLAX, "tackle"), able("prankster", GEODUDE, "growl")).copy(terrain = TerrainState(Terrain.PSYCHIC, 4))
        assertTrue(snorlax.useless("growl"))
        // And of a Prankster in front, that a Quick Guard has something to stop
        assertFalse(duel(able("prankster", SNORLAX, "growl"), plain(GEODUDE, "quick-guard")).useless("quick-guard"))
        assertTrue(duel(plain(SNORLAX, "growl"), plain(GEODUDE, "quick-guard")).useless("quick-guard"))
    }

    @Test
    fun `the rival does not switch out of a Shadow Tag`() {
        fun state(ability: String) = teams(
            listOf(able(ability, SQUIRTLE, "water-gun")),
            listOf(plain(CHARMANDER, "ember"), plain(BULBASAUR, "vine-whip")),
        ).at(Difficulty.HARD)
        assertTrue((1..40).any { BattleAi.action(state(NO_ABILITY).at(Difficulty.entries.last()), Random(it)) is Action.Switch })
        assertTrue((1..40).none { BattleAi.action(state("shadow-tag").at(Difficulty.entries.last()), Random(it)) is Action.Switch })
    }
}
