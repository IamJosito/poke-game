package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.FormChanged
import dev.pokegame.battle.BattleEvent.Switched
import dev.pokegame.battle.BattleEvent.Transformed
import dev.pokegame.battle.BattleEvent.Unmasked
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.pokedex.StatBlock
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val CASTFORM = 351
private const val CHERRIM = 421
private const val ARCEUS = 493
private const val DARMANITAN = 555
private const val SURE = 50

/**
 * Those that change the form or the looks of who has them. None of their species is in the game yet, so
 * another one takes their forms here
 */
class FormsAndIllusionsTest : DuelTest() {
    private fun BattleState.sure(player: String, rival: String = "splash") = play(player, rival, Always(SURE))

    /** The one of the player with the forms of [species] */
    private fun BattleState.formsOf(species: Int) = withPlayer { it.copy(forms = BattleForms.of(species)).inItsForm() }

    private fun BattleState.switching(index: Int, rival: String = "splash") =
        BattleEngine.playTurn(this, Action.Switch(index), Action.UseMove(rival), Always(SURE))

    private fun castform(vararg moves: String, rival: NewPokemon = plain(GEODUDE, "splash")) =
        teams(listOf(able("forecast", SNORLAX, *moves), plain(RATTATA, "splash")), listOf(rival)).formsOf(CASTFORM)

    // The data

    @Test
    fun `the forms are those of the four species, with types that exist and what their ability asks for`() {
        assertEquals(setOf(CASTFORM, CHERRIM, ARCEUS, DARMANITAN), BattleForms.all.keys)
        assertTrue(BattleForms.all.values.flatten().all { form -> form.sprite.isNotEmpty() && form.types.all { it in TYPES } })
        assertEquals(setOf("sunny", "rainy", "snowy"), BattleForms.of(CASTFORM).keys)
        assertEquals(TYPES - "normal", BattleForms.of(ARCEUS).keys)
        assertEquals(StatBlock(105, 30, 105, 140, 105, 55), BattleForms.of(DARMANITAN).getValue("zen").baseStats)
        assertEquals(emptyMap(), BattleForms.of(SNORLAX))
        // They come with the Pokémon as it enters the battle
        assertEquals(emptyMap(), combatant(plain(SNORLAX, "splash")).forms)
    }

    // Forecast and Flower Gift

    @Test
    fun `Forecast follows the weather, and goes back with it`() {
        val cases = listOf(
            Triple("sunny-day", "sunny", "fire"), Triple("rain-dance", "rainy", "water"),
            Triple("snowscape", "snowy", "ice"), Triple("hail", "snowy", "ice"),
        )
        for ((move, form, type) in cases) {
            val turn = castform(move, "sandstorm").play(move)
            val sprite = BattleForms.of(CASTFORM).getValue(form).sprite
            assertEquals(listOf(Ability(me, SNORLAX, "forecast"), FormChanged(me, form, sprite, listOf(type))), turn.events.filter { it is Ability || it is FormChanged })
            assertEquals(listOf(type), turn.mine.types)
            assertEquals(form, turn.mine.form?.id)
            val back = turn.state.play("sandstorm")
            assertNull(back.mine.form)
            assertEquals(listOf(FormChanged(me, types = listOf("normal"))), back.all<FormChanged>())
        }
        val ending = castform("sunny-day", "splash").play("sunny-day").state.let { it.copy(weather = it.weather?.copy(turns = 1)) }.play("splash")
        assertEquals(listOf("normal"), ending.mine.types)
    }

    @Test
    fun `Forecast changes as it comes out, and does not with an umbrella nor while the weather is calmed`() {
        val rain = WeatherState(Weather.RAIN, 4)
        val state = teams(listOf(plain(RATTATA, "splash"), able("forecast", SNORLAX, "splash")), listOf(plain(GEODUDE, "splash"))).copy(weather = rain)
        val ready = state.copy(player = state.player.copy(members = state.player.members.map { it.copy(forms = BattleForms.of(CASTFORM)) }))
        assertEquals("rainy", ready.switching(1).mine.form?.id)
        val dry = castform("rain-dance").withPlayer { it.copy(heldItem = "utility-umbrella") }.play("rain-dance")
        assertNull(dry.mine.form)

        val calmed = teams(
            listOf(able("forecast", SNORLAX, "splash")), listOf(plain(GEODUDE, "splash"), able("air-lock", RATTATA, "splash")),
        ).formsOf(CASTFORM).copy(weather = rain).play("splash")
        assertEquals("rainy", calmed.mine.form?.id)
        val locked = BattleEngine.playTurn(calmed.state, Action.UseMove("splash"), Action.Switch(1), Unlucky())
        assertNull(locked.mine.form)
        val free = BattleEngine.playTurn(locked.state, Action.UseMove("splash"), Action.Switch(0), Unlucky())
        assertEquals("rainy", free.mine.form?.id)
    }

    @Test
    fun `without its ability it stays as it was, and it is itself again once it leaves`() {
        val sunny = castform("sunny-day", "rain-dance", rival = plain(GEODUDE, "gastro-acid", "splash")).sure("sunny-day", "gastro-acid").state
        assertEquals(NO_ABILITY, sunny.player.current.ability)
        val rained = sunny.play("rain-dance")
        assertEquals("sunny", rained.mine.form?.id)
        val left = rained.state.switching(1).state
        assertEquals(listOf("normal"), left.player.members.first().types)
        assertNull(left.player.members.first().form)
        // The types a move had given it are gone with the change
        val soaked = castform("sunny-day").withPlayer { it.retyped(listOf("water")).copy(addedType = "ghost") }.play("sunny-day")
        assertEquals(listOf("fire"), soaked.mine.types)
        // Nobody else changes with it
        assertEquals(emptyList(), duel(able("forecast", SNORLAX, "sunny-day")).play("sunny-day").all<FormChanged>())
    }

    @Test
    fun `Flower Gift opens in the sun, with more Attack and more Special Defense`() {
        val shut = teams(listOf(able(FLOWER_GIFT, SNORLAX, "sunny-day", "wing-attack", "splash")), listOf(plain(charizard, "swift", "splash"))).formsOf(CHERRIM)
            .withPlayer { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }.withRival { it.copy(hp = 999, stats = it.stats.copy(hp = 999)) }
        val open = shut.play("sunny-day").state
        assertEquals("sunshine", open.player.current.form?.id)
        fun BattleState.dealt(own: String, theirs: String, side: SideId) = sure(own, theirs).lostTo(DamageSource.MOVE).filter { it.side == side }.sumOf { it.amount }
        val (usual, stronger) = shut.dealt("wing-attack", "splash", foe) to open.dealt("wing-attack", "splash", foe)
        assertTrue(stronger in usual * 3 / 2 - 2..usual * 3 / 2 + 2)
        val (hit, softer) = shut.dealt("splash", "swift", me) to open.dealt("splash", "swift", me)
        assertTrue(softer in hit * 2 / 3 - 2..hit * 2 / 3 + 2)
        // Only what guards it can be broken
        val broken = open.withRival { it.copy(abilityOverride = "mold-breaker") }
        assertEquals(hit, broken.dealt("splash", "swift", me))
        // Who only has the ability gets nothing from it
        assertEquals(usual, open.withPlayer { it.copy(forms = emptyMap(), form = null) }.dealt("wing-attack", "splash", foe))
    }

    // Zen Mode

    private fun darmanitan(vararg moves: String) =
        teams(listOf(able(ZEN_MODE, SNORLAX, *moves), plain(RATTATA, "splash")), listOf(plain(GEODUDE, "splash", "gastro-acid"))).formsOf(DARMANITAN)

    @Test
    fun `Zen Mode comes at the end of the turn with half the HP, with other stats and types, and goes with them`() {
        val state = darmanitan("splash", "recover").withPlayer { it.copy(hp = it.stats.hp / 2) }
        val usual = state.player.current.stats
        val zen = state.play("splash")
        assertEquals("zen", zen.mine.form?.id)
        assertEquals(listOf("fire", "psychic"), zen.mine.types)
        val base = checkNotNull(BattleForms.of(DARMANITAN).getValue("zen").baseStats)
        assertEquals(Pokedex.stats(base, 50, "hardy", StatBlock()).copy(hp = usual.hp), zen.mine.stats)
        assertEquals(state.player.current.hp, zen.mine.hp)
        // Showdown gives it no banner, so the event tells which ability it is
        assertEquals(emptyList(), zen.all<Ability>())
        assertEquals(ZEN_MODE, zen.all<FormChanged>().single().ability)
        assertEquals(emptyList(), zen.state.play("splash").all<FormChanged>())

        val back = zen.state.play("recover")
        assertNull(back.mine.form)
        assertEquals(usual, back.mine.stats)
        assertNull(darmanitan("splash").withPlayer { it.copy(hp = it.stats.hp / 2 + 1) }.play("splash").mine.form)
    }

    @Test
    fun `Zen Mode is over for who leaves, survives a Gastro Acid, and grows with its level`() {
        val zen = darmanitan("splash").withPlayer { it.copy(hp = 40) }.play("splash").state
        val out = zen.switching(1).state.player.members.first()
        assertEquals(combatant(able(ZEN_MODE, SNORLAX, "splash")).stats, out.stats)
        assertNull(out.formless)
        val kept = zen.sure("splash", "gastro-acid")
        assertEquals("zen", kept.mine.form?.id)
        assertTrue(kept.failed(foe))

        val almost = Pokedex.experienceToNext(SNORLAX, 50, 0) - 1
        val strong = able(ZEN_MODE, SNORLAX, "surf").copy(experience = almost)
        val won = teams(listOf(strong), listOf(plain(GEODUDE, "splash"), plain(GEODUDE, "splash"))).formsOf(DARMANITAN).withPlayer { it.copy(hp = 40) }
            .play("surf")
        assertEquals(51, won.mine.pokemon.level)
        val grown = won.state.play("surf").state.player.current
        val zenAt51 = Pokedex.stats(checkNotNull(BattleForms.of(DARMANITAN).getValue("zen").baseStats), 51, "hardy", StatBlock())
        assertEquals(zenAt51.specialAttack, grown.stats.specialAttack)
        val inZen = teams(listOf(strong), listOf(plain(GEODUDE, "splash"), plain(GEODUDE, "splash"))).formsOf(DARMANITAN)
            .withPlayer { it.taking(it.forms["zen"]).copy(hp = 40) }.play("surf").mine
        assertEquals(zenAt51.specialAttack, inZen.stats.specialAttack)
        assertEquals(Pokedex.stats(SNORLAX, 51, "hardy", StatBlock()), inZen.ownStats)
    }

    @Test
    fun `who turns into one in another form takes that form, and its own does not change any more`() {
        val zen = duel(plain(charizard, "transform", "splash"), able(ZEN_MODE, SNORLAX, "splash"))
            .withRival { it.copy(forms = BattleForms.of(DARMANITAN)).let { one -> one.taking(one.forms["zen"]) } }
        val copied = zen.play("transform")
        assertEquals(listOf("fire", "psychic"), copied.mine.types)
        assertEquals(zen.rival.current.stats.specialAttack, copied.mine.stats.specialAttack)
        assertEquals("10017", copied.all<Transformed>().single().sprite)
        assertEquals("10017", copied.state.player.toResponse(copied.state, me).members.first().transformedInto?.sprite)
        val later = copied.state.withPlayer { it.copy(hp = 1) }.play("splash")
        assertEquals(emptyList(), later.all<FormChanged>().filter { it.side == me })
        assertEquals(listOf("fire", "flying"), copied.mine.recalled().types)
    }

    // Multitype

    private fun arceus(item: String?, vararg moves: String, rival: NewPokemon = plain(GEODUDE, "splash")) =
        teams(listOf(able(MULTITYPE, SNORLAX, *moves).copy(heldItem = item), plain(RATTATA, "splash")), listOf(rival)).formsOf(ARCEUS)

    @Test
    fun `Multitype is of the type of its plate from the beginning, out of the battle and without it working too`() {
        val fire = arceus("flame-plate", "judgment", "splash")
        assertEquals(listOf("fire"), fire.player.current.types)
        assertEquals("493-fire", fire.player.toResponse(fire, me).members.first().sprite)
        assertEquals(listOf("normal"), arceus("leftovers", "splash").player.current.types)
        assertEquals(listOf("normal"), arceus(null, "splash").player.current.types)
        val left = fire.switching(1)
        assertEquals(listOf("fire"), left.state.player.members.first().types)
        val back = left.state.switching(0)
        assertEquals(emptyList(), back.all<FormChanged>())
        assertEquals("493-fire", back.all<Switched>().single().sprite)
        assertEquals(listOf("fire"), fire.withPlayer { it.copy(embargo = 3) }.play("splash").mine.types)
    }

    @Test
    fun `nothing changes the types of a Multitype nor takes its plate away`() {
        for (move in listOf("soak", "magic-powder")) {
            val tried = arceus("flame-plate", "splash", rival = plain(GEODUDE, move)).sure("splash", move)
            assertEquals(listOf("fire"), tried.mine.types, move)
            assertTrue(tried.failed(foe), move)
        }
        for (move in listOf("knock-off", "thief", "trick", "corrosive-gas", "switcheroo")) {
            val tried = arceus("flame-plate", "splash", rival = plain(charizard, move)).sure("splash", move)
            assertEquals("flame-plate", tried.mine.heldItem, move)
        }
        assertTrue(arceus("flame-plate", "fling").sure("fling").failed())
        assertTrue(arceus("flame-plate", "trick").sure("trick").failed())
        assertTrue(arceus("flame-plate", "bestow").sure("bestow").failed())
        // Anything else it holds can go
        assertNull(arceus("leftovers", "splash", rival = plain(charizard, "knock-off")).sure("splash", "knock-off").mine.heldItem)
        // Nor does it take a plate from anybody, while who has no Multitype loses its own as usual
        assertNull(arceus(null, "thief", rival = plain(charizard, "splash").copy(heldItem = "sky-plate")).sure("thief").mine.heldItem)
        assertEquals("sky-plate", duel(plain(SNORLAX, "thief"), plain(charizard, "splash").copy(heldItem = "sky-plate")).sure("thief").mine.heldItem)
    }

    // Illusion

    /** A Rattata with Illusion that looks like the Charizard, at the end of the team, of another level and nickname */
    private val trickster = able(ILLUSION, RATTATA, "splash", "strength", "u-turn").copy(nickname = "Liar", gender = "female")
    private val model = plain(charizard, "splash", "flamethrower").copy(nickname = "Real", gender = "male", shiny = true, level = 60)
    private val middle = plain(SQUIRTLE, "splash")

    private fun masked(rival: NewPokemon = plain(GEODUDE, "splash", "strength", "poison-gas", "growl"), rules: BattleRules = TRAINER) =
        teams(listOf(trickster, middle, model), listOf(rival), rules)

    private fun looks(state: BattleState, side: SideId) = state.team(side).toResponse(state, side)

    /** Nothing of who it really is in what the player is told of the rival */
    private fun assertHidden(json: String) {
        assertFalse("Liar" in json, json)
        assertFalse(ILLUSION in json, json)
        assertFalse("disguise" in json, json)
    }

    @Test
    fun `it comes out looking like the last one of its team still standing, unless it is itself`() {
        assertEquals(2, masked().player.current.guise)
        fun last(vararg fainted: Int) = masked().run {
            val members = player.members.mapIndexed { index, it -> if (index in fainted) it.copy(hp = 0) else it }
            BattleTurn(copy(player = player.copy(members = members)), Unlucky()).apply { disguise(me) }.state.player.current.guise
        }
        assertEquals(1, last(2))
        assertNull(last(1, 2))
        assertNull(teams(listOf(middle, trickster), listOf(middle)).switching(1).mine.guise)
        assertNull(teams(listOf(plain(RATTATA, "splash"), model), listOf(middle)).player.current.guise)
        // Under the gas it does not work
        assertNull(teams(listOf(trickster, model), listOf(able("neutralizing-gas", GEODUDE, "splash"))).player.current.guise)
    }

    @Test
    fun `its own side is told of the disguise, and the other one only sees who it looks like`() {
        val state = masked()
        val own = looks(state, me).members.first()
        assertEquals(RATTATA, own.pokemonId)
        assertEquals(Disguise(charizard, true, "Real", "male"), own.disguise)

        val seen = looks(state.mirrored(), foe)
        assertEquals(2, seen.active)
        val fake = seen.members[2]
        assertEquals(listOf("Real", "male", "true", "50"), listOf(fake.nickname, fake.gender, "${fake.shiny}", "${fake.level}"))
        assertEquals(listOf("fire", "flying"), fake.types)
        assertEquals(Pokedex.stats(charizard, 50, "hardy", StatBlock()).hp, fake.maxHp)
        assertEquals(fake.maxHp, fake.hp)
        // The place of the one it copies is for who has not been seen
        assertEquals(listOf(RATTATA, SQUIRTLE, charizard), seen.members.map { it.pokemonId })
        assertTrue(seen.members.all { it.disguise == null })
    }

    @Test
    fun `a hit gives it away, and nothing else does`() {
        val hit = masked().sure("splash", "strength")
        val shown = hit.all<Unmasked>().single()
        assertEquals(listOf(me, 0, RATTATA, "Liar"), listOf(shown.side, shown.index, shown.pokemonId, shown.nickname))
        assertEquals(hit.mine.hp, shown.hp)
        assertNull(hit.mine.guise)
        assertTrue(ILLUSION in hit.mine.seenAbilities)
        // It has no banner in Showdown
        assertEquals(emptyList(), hit.all<Ability>())
        // Before it falls, if that hit is the last one
        val fallen = masked().withPlayer { it.copy(hp = 1) }.sure("splash", "strength")
        assertTrue(fallen.events.indexOfFirst { it is Unmasked } < fallen.events.indexOfFirst { it is BattleEvent.Fainted })

        assertEquals(2, masked().sure("splash", "poison-gas").mine.guise)
        assertEquals(2, masked().withPlayer { it.copy(status = Status.BURN) }.sure("splash").mine.guise)
        assertEquals(2, masked().withPlayer { it.copy(substitute = 200) }.sure("splash", "strength").mine.guise)
        assertEquals(2, masked().copy(weather = WeatherState(Weather.SANDSTORM, 3)).sure("splash").mine.guise)
        assertNull(masked().copy(futures = mapOf(me to FutureSight(1, 0))).sure("splash").mine.guise)
        val struggled = masked().withRival { it.copy(moves = listOf(BattleMove("strength", 0, 15))) }.sure("splash", "strength")
        assertNull(struggled.mine.guise)
    }

    @Test
    fun `losing its ability gives it away too, and nobody can turn into it meanwhile`() {
        for (move in listOf("gastro-acid", "worry-seed", "simple-beam")) {
            val lost = masked(plain(GEODUDE, move)).sure("splash", move)
            assertEquals(1, lost.all<Unmasked>().size, move)
        }
        val state = teams(listOf(trickster, model), listOf(plain(GEODUDE, "splash"), able("neutralizing-gas", SNORLAX, "splash")))
        val gas = BattleEngine.playTurn(state, Action.UseMove("splash"), Action.Switch(1), Unlucky())
        assertEquals(1, gas.all<Unmasked>().size)
        val copied = masked(plain(GEODUDE, "transform")).sure("splash", "transform")
        assertTrue(copied.failed(foe))
        assertNull(copied.theirs.transformed)
        assertNull(masked(able("imposter", GEODUDE, "splash")).rival.current.transformed)
        // It cannot be swapped, so that changes nothing
        assertEquals(2, masked(able("blaze", GEODUDE, "skill-swap")).sure("splash", "skill-swap").mine.guise)
    }

    @Test
    fun `in a versus battle nothing the other person is sent tells who it is until it is seen`() {
        val state = masked(rules = versusRules(experience = true)).withPlayer { it.copy(heldItem = "leftovers", hp = it.stats.hp / 2) }
        assertHidden(Json.encodeToString(state.viewFor(foe)).replace(""""nickname":"Liar"""", "").also { assertTrue("Real" in it) })
        val turn = BattleEngine.playVersus(state, mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("poison-gas")), Always(SURE))
        assertTrue(turn.all<Damage>().isNotEmpty())
        val told = turn.events.viewFor(foe)
        assertHidden(Json.encodeToString(told))
        val looks = Pokedex.stats(charizard, 50, "hardy", StatBlock()).hp
        val rival = turn.state.viewFor(foe).rival
        assertEquals(looks, rival.members[rival.active].maxHp)
        // The HP it has been told add up with those it is shown
        assertEquals(rival.members[rival.active].hp, told.filterIsInstance<Damage>().last { it.side == foe }.hp)
        assertTrue(told.filterIsInstance<BattleEvent.Item>().all { it.pokemonId == charizard })
        // Its own side does know
        assertTrue(ILLUSION !in Json.encodeToString(told) && turn.state.viewFor(me).player.members.first().disguise != null)
    }

    @Test
    fun `who comes out in disguise is told to be at the place of who it looks like, and to its side who it looks like`() {
        val rules = versusRules(experience = false)
        val state = teams(listOf(middle, trickster, model), listOf(plain(GEODUDE, "splash", "strength")), rules)
        fun BattleState.turn(own: Action, theirs: String = "splash") = BattleEngine.playVersus(this, mapOf(me to own, foe to Action.UseMove(theirs)), Always(SURE))
        val out = state.turn(Action.Switch(1))
        val seen = out.events.viewFor(foe).filterIsInstance<Switched>().single()
        assertEquals(listOf(0, 2), listOf(seen.from, seen.to))
        assertEquals(Pokedex.stats(charizard, 50, "hardy", StatBlock()).hp, seen.maxHp)
        assertNull(seen.disguise)
        val own = out.events.viewFor(me).filterIsInstance<Switched>().single()
        assertEquals(listOf(0, 1), listOf(own.from, own.to))
        assertEquals("Real", own.disguise?.nickname)
        assertNull(own.hp)

        // Anybody else that comes out for the rival is told in the same way, so that is not a sign of anything
        val plainly = state.turn(Action.Switch(2)).events.viewFor(foe).filterIsInstance<Switched>().single()
        assertEquals(model.level, 60)
        assertEquals(listOf(0, 2), listOf(plainly.from, plainly.to))
        assertEquals(combatant(model).stats.hp, plainly.maxHp)
    }

    @Test
    fun `back in its ball it is still taken for the other one, until that one comes out`() {
        val rules = versusRules(experience = false)
        val state = teams(listOf(trickster, middle, model), listOf(plain(GEODUDE, "splash")), rules)
            .withPlayer { it.copy(hp = it.stats.hp / 2) }
        fun BattleState.switch(index: Int) = BattleEngine.playVersus(this, mapOf(me to Action.Switch(index), foe to Action.UseMove("splash")), Always(SURE))
        val left = state.switch(1)
        val seen = left.events.viewFor(foe).filterIsInstance<Switched>().single()
        assertEquals(listOf(2, 1), listOf(seen.from, seen.to))
        val bench = left.state.viewFor(foe).rival
        assertEquals(1, bench.active)
        // Hurt as it was seen
        assertTrue(bench.members[2].hp in bench.members[2].maxHp / 2 - 1..bench.members[2].maxHp / 2 + 1)
        assertEquals(bench.members[0].maxHp, bench.members[0].hp)

        val real = left.state.switch(2)
        assertEquals(listOf(1, 2), real.events.viewFor(foe).filterIsInstance<Switched>().single().let { listOf(it.from, it.to) })
        assertTrue(real.state.player.members.all { it.guise == null })
        // And it can do it again
        assertEquals(2, real.state.switch(0).mine.guise)
    }

    @Test
    fun `the unmasked one is told with its real place and HP to both`() {
        val turn = BattleEngine.playVersus(
            masked(rules = versusRules(experience = false)), mapOf(me to Action.UseMove("splash"), foe to Action.UseMove("strength")), Always(SURE),
        )
        for (side in SideId.entries) {
            val events = turn.events.viewFor(side)
            val shown = events.filterIsInstance<Unmasked>().single()
            assertEquals(turn.mine.hp to turn.mine.stats.hp, shown.hp to shown.maxHp)
            assertEquals(0, shown.index)
        }
        assertEquals(0, turn.state.viewFor(foe).rival.active)
        assertEquals("Liar", turn.state.viewFor(foe).rival.members[0].nickname)
        // The hit was still to the one it looked like
        val hit = turn.events.viewFor(foe).filterIsInstance<Damage>().first()
        assertNotEquals(turn.mine.hp, hit.hp)
    }

    @Test
    fun `one that comes back with a Revival Blessing is told at the place it is known to be at`() {
        val state = teams(listOf(middle.copy(moves = listOf("revival-blessing")), trickster, model), listOf(plain(GEODUDE, "splash")))
        val members = state.player.members.mapIndexed { index, it -> if (index == 1) it.copy(hp = 0, guise = 2) else it }
        val asked = state.copy(player = state.player.copy(members = members)).sure("revival-blessing").state
        val back = BattleEngine.replace(asked, 1, Unlucky())
        assertEquals(1, back.all<BattleEvent.Revived>().single().index)
        val seen = back.events.map { it.mirrored() }.asSeen().filterIsInstance<BattleEvent.Revived>().single()
        assertEquals(2, seen.index)
        assertEquals(looks(back.state.mirrored(), foe).members[2].hp, seen.hp)
    }

    // The rival

    private fun choices(state: BattleState) =
        (1..60).map { (BattleAi.action(state.copy(rules = state.rules.copy(difficulty = Difficulty.HARD)), Random(it)) as Action.UseMove).move }.toSet()

    @Test
    fun `the rival is taken in by the Illusion, until something does not do what it should`() {
        // A Ghost that looks like a Rattata
        val state = teams(listOf(able(ILLUSION, GASTLY, "splash"), plain(RATTATA, "splash")), listOf(plain(SQUIRTLE, "strength", "water-gun", "splash")))
        assertEquals(setOf("strength"), choices(state))
        val puzzled = state.sure("splash", "strength")
        assertEquals(0, puzzled.lostTo(DamageSource.MOVE).size)
        assertEquals(1, puzzled.mine.guise)
        assertEquals(setOf("water-gun"), choices(puzzled.state))
        // And falls for it again the next time
        val again = puzzled.state.switching(1).state.switching(0).state
        assertEquals(setOf("strength"), choices(again))
        // It knows no more of its moves than the ones it has seen
        val looking = state.fooled().player.current
        assertEquals(listOf("splash"), looking.moves.map { it.id })
        assertEquals(RATTATA, looking.pokemon.pokemonId)
        assertFalse(ILLUSION == looking.baseAbility)
    }

    // What is saved

    @Test
    fun `a battle saved before the forms and the illusions still loads, and one of today keeps them`() {
        val state = masked().formsOf(CASTFORM)
        assertEquals(state, Json.decodeFromString<BattleState>(Json.encodeToString(state)))
        val zen = darmanitan("splash").withPlayer { it.copy(hp = 40) }.play("splash").state
        assertEquals(zen, Json.decodeFromString<BattleState>(Json.encodeToString(zen)))

        val root = Json.parseToJsonElement(Json.encodeToString(duel(plain(charizard, "tackle")))).jsonObject
        val gone = setOf("forms", "form", "formless", "guise", "slowTurns")
        val old = JsonObject(
            root + listOf("player", "rival").associateWith { side ->
                val team = root.getValue(side).jsonObject
                JsonObject(team + ("members" to JsonArray((team.getValue("members") as JsonArray).map { JsonObject(it.jsonObject - gone) })))
            },
        )
        val loaded = Json.decodeFromString<BattleState>(old.toString())
        assertTrue(loaded.play("tackle").all<Damage>().isNotEmpty())
        assertNull(loaded.player.current.guise)
    }
}
