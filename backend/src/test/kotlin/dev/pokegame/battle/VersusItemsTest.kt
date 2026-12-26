package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Evolved
import dev.pokegame.battle.BattleEvent.Experience
import dev.pokegame.battle.BattleEvent.Item
import dev.pokegame.battle.BattleEvent.ItemMoved
import dev.pokegame.battle.BattleEvent.Rewards
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.battle.BattleEvent.TerrainChanged
import dev.pokegame.battle.BattleEvent.WeatherChanged
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.math.abs
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val ABRA = 63
private const val MAGIKARP = 129

/** The items in a battle between two people. Every test is played with each of them on either side */
class VersusItemsTest : DuelTest() {
    private fun NewPokemon.holding(item: String) = copy(heldItem = item)

    /** [own] fight for [side], in a battle that has just started */
    private fun begin(side: SideId, own: List<NewPokemon>, other: List<NewPokemon>, experience: Boolean = false): TurnResult {
        val (player, rival) = if (side == me) own to other else other to own
        return BattleEngine.start(player, rival, versusRules(experience), Unlucky())
    }

    private fun begin(side: SideId, own: NewPokemon, other: NewPokemon) = begin(side, listOf(own), listOf(other)).state

    private fun BattleState.play(side: SideId, own: String, other: String = "splash", random: Random = Unlucky()) =
        BattleEngine.playVersus(this, mapOf(side to Action.UseMove(own), side.other to Action.UseMove(other)), random)

    private fun BattleState.sendOut(side: SideId, index: Int) =
        BattleEngine.playVersus(this, mapOf(side to Action.Switch(index)), Unlucky())

    private fun BattleState.with(side: SideId, change: (Combatant) -> Combatant) =
        if (side == me) withPlayer(change) else withRival(change)

    private fun BattleState.hurt(side: SideId) = with(side) { it.copy(hp = it.hp / 2) }

    /** What [side] is told of a turn, as it goes over the network */
    private fun TurnResult.toldTo(side: SideId): String =
        Json.encodeToString(state.viewFor(side)) + Json.encodeToString(events.viewFor(side))

    /** What the ones out hold as [side] sees it: its own and that of the other */
    private fun BattleState.seenBy(side: SideId): Pair<String?, String?> =
        viewFor(side).run { player.members[player.active].heldItem to rival.members[rival.active].heldItem }

    /** The same event for its own side, as the player, and for the other one, as the rival */
    private fun TurnResult.assertTold(side: SideId, asPlayer: BattleEvent, asRival: BattleEvent) {
        assertTrue(asPlayer in events.viewFor(side), "$asPlayer")
        assertTrue(asRival in events.viewFor(side.other), "$asRival")
    }

    @Test
    fun `nobody is told what the other one holds until it goes off`() {
        for (side in SideId.entries) {
            val start = begin(side, listOf(plain(SNORLAX, "splash").holding("leftovers")), listOf(plain(GEODUDE, "splash")))
            val quiet = start.state.play(side, "splash")
            for (result in listOf(start, quiet)) {
                assertEquals("leftovers" to null, result.state.seenBy(side))
                assertEquals(null to null, result.state.seenBy(side.other))
                assertFalse("leftovers" in result.toldTo(side.other))
            }

            val healed = quiet.state.hurt(side).play(side, "splash")

            healed.assertTold(side, Item(me, SNORLAX, "leftovers", false), Item(foe, SNORLAX, "leftovers", false))
            assertEquals("leftovers" to null, healed.state.seenBy(side))
            assertEquals(null to "leftovers", healed.state.seenBy(side.other))
        }
    }

    @Test
    fun `an item that is stolen is told to both, and is still of who brought it`() {
        for (side in SideId.entries) {
            val state = begin(side, plain(charizard, "thief"), plain(SNORLAX, "splash").holding("charcoal"))

            val stolen = state.play(side, "thief")

            stolen.assertTold(
                side,
                ItemMoved(me, charizard, "charcoal", ItemFate.STOLEN, foe),
                ItemMoved(foe, charizard, "charcoal", ItemFate.STOLEN, me),
            )
            assertEquals("charcoal" to null, stolen.state.seenBy(side))
            assertEquals(null to "charcoal", stolen.state.seenBy(side.other))
            assertEquals(ItemOwner(side.other, 0), stolen.state.team(side).current.itemOwner)
            // Each one sees the battle from its side, and so whose the item is
            assertEquals(ItemOwner(side, 0), stolen.state.mirrored().team(side.other).current.itemOwner)
            assertEquals(stolen.state, stolen.state.mirrored().mirrored())
            assertEquals("charcoal", stolen.state.team(side.other).current.pokemon.heldItem)
        }
    }

    @Test
    fun `Trick swaps what they hold, which both see from then on`() {
        for (side in SideId.entries) {
            val state = begin(side, plain(charizard, "trick").holding("choice-band"), plain(SNORLAX, "splash").holding("charcoal"))

            val swapped = state.play(side, "trick")

            swapped.assertTold(
                side,
                ItemMoved(me, charizard, "charcoal", ItemFate.SWAPPED),
                ItemMoved(foe, charizard, "charcoal", ItemFate.SWAPPED),
            )
            swapped.assertTold(
                side,
                ItemMoved(foe, SNORLAX, "choice-band", ItemFate.SWAPPED),
                ItemMoved(me, SNORLAX, "choice-band", ItemFate.SWAPPED),
            )
            assertEquals("charcoal" to "choice-band", swapped.state.seenBy(side))
            assertEquals("choice-band" to "charcoal", swapped.state.seenBy(side.other))
        }
    }

    @Test
    fun `a berry is eaten and had back, and never counts as lost`() {
        for (side in SideId.entries) {
            val state = begin(side, plain(SNORLAX, "splash", "recycle").holding("sitrus-berry"), plain(GEODUDE, "splash")).hurt(side)

            val eaten = state.play(side, "splash")

            eaten.assertTold(side, Item(me, SNORLAX, "sitrus-berry", true), Item(foe, SNORLAX, "sitrus-berry", true))
            assertEquals(null to null, eaten.state.seenBy(side.other))
            assertEquals("sitrus-berry", eaten.state.viewFor(side.other).rival.members.single().spentItem)
            assertEquals(side, checkNotNull(eaten.state.team(side).current.usedItem).owner.side)
            assertEquals(side.other, checkNotNull(eaten.state.mirrored().team(side.other).current.usedItem).owner.side)
            assertEquals(emptyMap(), eaten.state.berriesEaten())
            assertEquals(emptyMap(), eaten.state.mirrored().berriesEaten())

            val back = eaten.state.with(side) { it.copy(hp = it.stats.hp) }.play(side, "recycle")

            back.assertTold(
                side,
                ItemMoved(me, SNORLAX, "sitrus-berry", ItemFate.RECYCLED),
                ItemMoved(foe, SNORLAX, "sitrus-berry", ItemFate.RECYCLED),
            )
            assertEquals(null to "sitrus-berry", back.state.seenBy(side.other))
        }
    }

    @Test
    fun `Frisk and Knock Off show it to both`() {
        for (side in SideId.entries) {
            val holder = listOf(plain(SNORLAX, "splash").holding("charcoal"))
            val frisked = begin(side, listOf(able("frisk", charizard, "splash")), holder)

            frisked.assertTold(
                side,
                ItemMoved(foe, SNORLAX, "charcoal", ItemFate.REVEALED),
                ItemMoved(me, SNORLAX, "charcoal", ItemFate.REVEALED),
            )
            assertEquals(null to "charcoal", frisked.state.seenBy(side))

            val knocked = begin(side, listOf(plain(charizard, "knock-off")), holder).state.play(side, "knock-off")

            val move = knocked.events.viewFor(side).filterIsInstance<ItemMoved>().single()
            assertEquals("charcoal" to foe, move.item to move.emptied)
            assertEquals(me, knocked.events.viewFor(side.other).filterIsInstance<ItemMoved>().single().emptied)
            assertEquals(null to null, knocked.state.seenBy(side.other))
        }
    }

    @Test
    fun `what an item makes last longer looks as usual to the other one until it goes on`() {
        for (side in SideId.entries) {
            val own = plain(charizard, "sunny-day", "grassy-terrain", "splash")
            var weather = begin(side, own.holding("heat-rock"), plain(GEODUDE, "splash")).play(side, "sunny-day")
            var terrain = begin(side, own.holding("terrain-extender"), plain(GEODUDE, "splash")).play(side, "grassy-terrain")
            assertEquals(listOf(8, 7), weather.events.viewFor(side).filterIsInstance<WeatherChanged>().map { it.turns })
            assertEquals(listOf(5, 4), weather.events.viewFor(side.other).filterIsInstance<WeatherChanged>().map { it.turns })
            assertEquals(listOf(5, 4), terrain.events.viewFor(side.other).filterIsInstance<TerrainChanged>().map { it.turns })

            val told = List(6) {
                val seen = listOf(side, side.other).map { weather.state.viewFor(it) to terrain.state.viewFor(it) }
                listOf(weather, terrain).forEach { assertFalse("extendedBy" in it.toldTo(side.other)) }
                weather = weather.state.play(side, "splash")
                terrain = terrain.state.play(side, "splash")
                seen.map { (sun, grass) -> sun.weather?.turns to grass.terrain?.turns }
            }

            assertEquals((7 downTo 2).map { it to it }, told.map { it[0] })
            // It should have been over by then, so there is nothing left to hide
            assertEquals(listOf(4, 3, 2, 1, 3, 2).map { it to it }, told.map { it[1] })
            // One already seen hides nothing
            val seen = begin(side, own.holding("heat-rock"), plain(GEODUDE, "splash"))
                .with(side) { it.copy(itemSeen = true) }.play(side, "sunny-day")
            assertEquals(7, seen.state.viewFor(side.other).weather?.turns)
        }
    }

    @Test
    fun `neither the experience nor being free to leave tell what the other one holds`() {
        for (side in SideId.entries) {
            val stuck = begin(
                side,
                listOf(plain(SNORLAX, "splash").holding("shed-shell"), plain(GEODUDE, "splash")),
                listOf(plain(charizard, "splash")),
            ).state.with(side) { it.copy(held = true) }
            val free = stuck.with(side) { it.copy(heldItem = null) }

            assertFalse(stuck.viewFor(side).player.members.first().trapped)
            assertTrue(free.viewFor(side).player.members.first().trapped)
            assertEquals(
                free.viewFor(side.other).rival.members.first(),
                stuck.viewFor(side.other).rival.members.first(),
            )

            val trained = begin(
                side,
                listOf(pokemon(charizard, 30, "slash").holding("lucky-egg")),
                listOf(plain(GEODUDE, "splash"), plain(GEODUDE, "splash")),
                experience = true,
            ).state.with(side.other) { it.copy(hp = 1) }.play(side, "slash")
            assertTrue(trained.state.viewFor(side).player.members.single().experience > 0)
            assertEquals(0, trained.state.viewFor(side.other).rival.members.single().experience)
            assertFalse("lucky-egg" in trained.toldTo(side.other))
        }
    }

    @Test
    fun `only the one tied by its item knows it, and why`() {
        fun blocks(state: BattleState, side: SideId) =
            state.viewFor(side).player.members.first().moves.associate { it.id to it.block?.reason }
        for (side in SideId.entries) {
            val band = begin(side, plain(charizard, "scratch", "slash").holding("choice-band"), plain(SNORLAX, "splash"))
                .play(side, "scratch")
            assertEquals(mapOf("scratch" to null, "slash" to BlockReason.CHOICE), blocks(band.state, side))

            val vest = begin(
                side,
                listOf(plain(charizard, "scratch", "growl").holding("assault-vest")),
                listOf(plain(SNORLAX, "splash")),
            )
            assertEquals(mapOf("scratch" to null, "growl" to BlockReason.VEST), blocks(vest.state, side))

            val belch = begin(
                side,
                listOf(plain(SNORLAX, "scratch", "belch").holding("sitrus-berry")),
                listOf(plain(GEODUDE, "splash")),
            )
            assertEquals(mapOf("scratch" to null, "belch" to BlockReason.BERRY), blocks(belch.state, side))
            val fed = belch.state.hurt(side).play(side, "scratch")
            assertNull(blocks(fed.state, side)["belch"])

            for ((result, item) in listOf(band to "choice-band", vest to "assault-vest", belch to "sitrus-berry")) {
                val told = result.toldTo(side.other)
                assertTrue(listOf(item, "CHOICE", "VEST", "BERRY").none { it in told }, item)
                assertTrue(result.state.viewFor(side.other).player.members.all { it.moves.all { move -> move.block == null } })
            }
            // Out of time, it does what it can
            assertEquals(setOf("scratch"), (1..20).map { (band.state.randomAction(side, Random(it)) as Action.UseMove).move }.toSet())
        }
    }

    @Test
    fun `with an Eject Button only its side chooses, and then the turn goes on`() {
        for (side in SideId.entries) {
            val state = begin(
                side,
                listOf(plain(SNORLAX, "tackle").holding("eject-button"), plain(GEODUDE, "splash"), plain(RATTATA, "splash")),
                listOf(plain(charizard, "scratch")),
            ).state

            val pressed = state.play(side, "tackle", "scratch")

            assertEquals(Phase.REPLACING, pressed.state.phase)
            assertEquals(setOf(side), pressed.state.awaiting)
            assertTrue(pressed.state.viewFor(side).choosing)
            assertFalse(pressed.state.viewFor(side.other).choosing)
            pressed.assertTold(side, Item(me, SNORLAX, "eject-button", true), Item(foe, SNORLAX, "eject-button", true))
            // Whoever does not choose in time sends anybody of the bench
            val any = (1..30).map { pressed.state.randomAction(side, Random(it)) }.toSet()
            assertEquals(setOf<Action>(Action.Switch(1), Action.Switch(2)), any)
            // Either of them may give up meanwhile
            for (loser in SideId.entries) {
                val given = BattleEngine.forfeit(pressed.state, loser).state
                assertEquals(if (loser == me) Outcome.LOST else Outcome.WON, given.outcome)
                assertTrue(given.awaiting.isEmpty())
            }

            val replaced = pressed.state.sendOut(side, 2)

            assertEquals(Switched(side, 0, 2), replaced.events.first())
            assertEquals(Phase.CHOOSING, replaced.state.phase)
            assertEquals(SideId.entries.toSet(), replaced.state.awaiting)
            assertEquals(state.turn + 1, replaced.state.turn)
        }
    }

    @Test
    fun `when the one that attacks falls as the other leaves, each one chooses in its turn`() {
        for (side in SideId.entries) {
            val state = begin(
                side,
                listOf(plain(SNORLAX, "splash").holding("eject-button"), plain(GEODUDE, "splash")),
                listOf(plain(charizard, "double-edge"), plain(RATTATA, "splash")),
            ).state.with(side.other) { it.copy(hp = 1) }

            val hit = state.play(side, "splash", "double-edge")
            assertEquals(setOf(side), hit.state.awaiting)
            val first = hit.state.sendOut(side, 1)
            assertEquals(setOf(side.other), first.state.awaiting)
            val second = first.state.sendOut(side.other, 1)

            assertEquals(Phase.CHOOSING, second.state.phase)
            assertEquals(GEODUDE, second.state.team(side).current.pokemon.pokemonId)
            assertEquals(RATTATA, second.state.team(side.other).current.pokemon.pokemonId)
        }
    }

    @Test
    fun `only one of the two leaves in the same hit, by a Red Card, an Eject Button or an Eject Pack`() {
        val attackers = listOf(plain(charizard, "superpower").holding("eject-pack"), plain(RATTATA, "splash"))
        for (side in SideId.entries) {
            fun hit(item: String) = begin(
                side,
                listOf(plain(SNORLAX, "splash").holding(item), plain(GEODUDE, "splash")),
                attackers,
            ).state.play(side, "splash", "superpower")

            // The card sends out another one before the stats that fell matter
            val card = hit("red-card")
            assertEquals(listOf("red-card"), card.all<Item>().map { it.item })
            assertEquals(listOf(side.other), card.all<Switched>().map { it.side })
            assertEquals(Phase.CHOOSING, card.state.phase)

            val button = hit("eject-button")
            assertEquals(listOf("eject-button"), button.all<Item>().map { it.item })
            assertEquals(setOf(side), button.state.awaiting)
            val after = button.state.sendOut(side, 1)
            assertEquals(SideId.entries.toSet(), after.state.awaiting)
            assertFalse("eject-pack" in after.toldTo(side))

            val pack = hit("charcoal")
            assertEquals(setOf(side.other), pack.state.awaiting)
        }
    }

    @Test
    fun `Lucky Egg and Everstone count for either side, and Amulet Coin for none`() {
        val almost = Pokedex.experienceToNext(CHARMANDER, 15, 0) - 1
        val growing = pokemon(CHARMANDER, 15, "scratch", experience = almost)
        for (side in SideId.entries) {
            fun win(own: NewPokemon) = begin(side, listOf(own), listOf(plain(MAGIKARP, "splash")), experience = true)
                .state.with(side.other) { it.copy(hp = 1) }.play(side, "scratch")
            val usual = win(growing)
            val lucky = win(growing.holding("lucky-egg"))
            val still = win(growing.holding("everstone"))
            val coin = win(growing.holding("amulet-coin"))

            val gained = usual.all<Experience>().single().amount
            assertTrue(abs(lucky.all<Experience>().single().amount - gained * 1.5) <= 1, "$gained")
            assertEquals(listOf(side), usual.all<Evolved>().map { it.side })
            assertTrue(still.all<Evolved>().isEmpty())
            assertFalse(coin.state.prizeDoubled)
            assertEquals(usual.events, coin.events)
            assertTrue(coin.all<Rewards>().isEmpty())
        }
    }

    /** Two teams with nothing in common, whose items do all kinds of things */
    private val red = listOf(
        pokemon(charizard, 52, "flamethrower", "knock-off", "sunny-day", "superpower").holding("heat-rock"),
        pokemon(ABRA, 53, "trick", "teleport", "psychic").holding("choice-specs"),
        pokemon(RATTATA, 54, "thief", "recycle", "super-fang").holding("sitrus-berry"),
    )
    private val blue = listOf(
        pokemon(SNORLAX, 55, "body-slam", "fling", "recycle", "mean-look").holding("eject-button"),
        pokemon(GEODUDE, 56, "rock-throw", "self-destruct", "covet").holding("red-card"),
        pokemon(PIKACHU, 58, "thunderbolt", "switcheroo", "grassy-terrain").holding("life-orb"),
    )

    /**
     * Plays whole battles at random and checks that nobody is told of an item before it is seen, and
     * that both sides are worth the same. Answers everything that has happened
     */
    private fun fightOut(red: List<NewPokemon>, blue: List<NewPokemon>, battles: Int): List<BattleEvent> {
        val happened = mutableListOf<BattleEvent>()
        repeat(battles) { seed ->
            val choices = Random(seed)
            val known = SideId.entries.associateWith { side ->
                (if (side == me) red else blue).mapNotNull { it.heldItem }.toMutableSet()
            }
            var result = BattleEngine.start(red, blue, versusRules(experience = true), Random(seed))
            var steps = 0
            while (true) {
                val state = result.state
                happened += result.events
                for (side in SideId.entries) {
                    known.getValue(side) += result.all<Item>().map { it.item } + result.all<ItemMoved>().map { it.item }
                    val hidden = (red + blue).mapNotNull { it.heldItem } - known.getValue(side)
                    val told = result.toldTo(side)
                    assertTrue(hidden.none { "\"$it\"" in told }, "seed $seed, $side: $hidden")
                }
                if (state.phase == Phase.ENDED) break
                check(steps++ < 1000) { "The battle never ends" }
                val actions = state.awaiting.associateWith { side ->
                    val bench = state.team(side).bench
                    if (state.phase == Phase.CHOOSING && bench.isNotEmpty() && !state.trapped(side) && choices.nextInt(6) == 0) {
                        Action.Switch(bench.random(choices))
                    } else {
                        state.randomAction(side, choices)
                    }
                }
                result = BattleEngine.playVersus(state, actions, Random(seed * 1000 + steps))
                val swapped = BattleEngine.playVersus(
                    state.mirrored(),
                    actions.mapKeys { it.key.other },
                    Random(seed * 1000 + steps),
                )
                assertEquals(result.state.mirrored(), swapped.state)
                // Haze is for both sides, so it is always told of the same one
                fun List<BattleEvent>.told() = filterNot { it is BattleEvent.Message && it.key == MessageKey.ALL_STATS_CLEARED }
                assertEquals(result.events.map { it.mirrored() }.told(), swapped.events.told())
            }
        }
        return happened
    }

    @Test
    fun `in whole battles nobody is ever told of an item before it is seen, and both sides are worth the same`() {
        val moved = fightOut(red, blue, battles = 150).filterIsInstance<ItemMoved>().map { it.fate }.toSet()

        assertTrue(setOf(ItemFate.STOLEN, ItemFate.SWAPPED, ItemFate.THROWN, ItemFate.RECYCLED).all { it in moved }, "$moved")
    }

    @Test
    fun `so it is with the moves whose type, class or power change`() {
        val changing = listOf(
            pokemon(charizard, 52, "weather-ball", "burn-up", "sunny-day", "judgment").holding("heat-rock"),
            pokemon(ABRA, 53, "terrain-pulse", "fusion-bolt", "shell-side-arm", "trump-card").holding("flame-plate"),
            pokemon(RATTATA, 54, "rage", "beat-up", "secret-power", "lash-out").holding("eject-pack"),
        )
        val others = listOf(
            pokemon(SNORLAX, 55, "magnitude", "facade", "crush-grip", "growl").holding("leftovers"),
            pokemon(GEODUDE, 56, "weather-ball", "triple-kick", "foul-play", "metronome").holding("red-card"),
            pokemon(PIKACHU, 58, "grassy-terrain", "fusion-flare", "mind-blown", "fickle-beam").holding("terrain-extender"),
        )
        val told = fightOut(changing, others, battles = 100).filterIsInstance<BattleEvent.Message>().map { it.key }

        assertTrue(
            listOf(MessageKey.MAGNITUDE, MessageKey.ALL_OUT, MessageKey.RAGING, MessageKey.BURNT_OUT).all { it in told },
        )
    }

    @Test
    fun `and with those that depend on when they are used or leave something behind`() {
        val hunters = listOf(
            pokemon(charizard, 52, "pursuit", "beak-blast", "glaive-rush", "me-first").holding("choice-scarf"),
            pokemon(ABRA, 53, "salt-cure", "spectral-thief", "plasma-fists", "bide").holding("sitrus-berry"),
            pokemon(RATTATA, 54, "syrup-bomb", "throat-chop", "core-enforcer", "pursuit").holding("eject-pack"),
        )
        val hunted = listOf(
            pokemon(SNORLAX, 55, "shell-trap", "psychic-noise", "swords-dance", "recycle").holding("eject-button"),
            pokemon(GEODUDE, 56, "grassy-terrain", "steel-roller", "doom-desire", "pursuit").holding("terrain-extender"),
            pokemon(PIKACHU, 58, "double-shock", "jaw-lock", "alluring-voice", "present").holding("red-card"),
        )
        val told = fightOut(hunters, hunted, battles = 100).filterIsInstance<BattleEvent.Message>().map { it.key }

        assertTrue(
            listOf(MessageKey.HEATING_BEAK, MessageKey.SALTED, MessageKey.SYRUPED, MessageKey.DOOM_DESIRE_HIT).all { it in told },
        )
    }

    @Test
    fun `the plate that gives its type to Judgment is not told, and both see a Fire type burnt out`() {
        for (side in SideId.entries) {
            val holder = plain(charizard, "judgment", "burn-up").holding("splash-plate")
            val judged = begin(side, holder, plain(GEODUDE, "splash")).with(side.other) { it.copy(hp = it.stats.hp) }
                .play(side, "judgment")

            // Of Water, it is four times as strong against Rock and Ground
            assertEquals(4.0, judged.all<BattleEvent.Effectiveness>().single().multiplier)
            assertFalse("splash-plate" in judged.toldTo(side.other))

            val burnt = begin(side, holder, plain(SNORLAX, "splash")).play(side, "burn-up").state
            assertEquals(listOf("flying"), burnt.viewFor(side).player.members.single().types)
            assertEquals(listOf("flying"), burnt.viewFor(side.other).rival.members.single().types)
        }
    }
}
