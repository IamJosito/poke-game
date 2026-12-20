package dev.pokegame.battle

import dev.pokegame.battle.BattleEvent.Ability
import dev.pokegame.battle.BattleEvent.Damage
import dev.pokegame.battle.BattleEvent.Heal
import dev.pokegame.battle.BattleEvent.Message
import dev.pokegame.battle.BattleEvent.StatChanged
import dev.pokegame.battle.BattleEvent.StatusApplied
import dev.pokegame.battle.BattleEvent.StatusCured
import dev.pokegame.battle.BattleEvent.TerrainChanged
import dev.pokegame.battle.BattleEvent.WeatherChanged
import dev.pokegame.captures.NewPokemon
import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val PIDGEY = 16
private const val DEWGONG = 87

private fun with(ability: String, id: Int, vararg moves: String): NewPokemon =
    pokemon(id, 50, *moves).copy(ability = ability)

private fun plain(id: Int, vararg moves: String) = with(NO_ABILITY, id, *moves)

private fun duel(player: NewPokemon, rival: NewPokemon = plain(RATTATA, "splash")) = battle(player, rival)

private fun BattleState.under(weather: Weather) =
    copy(weather = WeatherState(weather, if (weather.extreme) null else 5))

private fun BattleState.on(terrain: Terrain) = copy(terrain = TerrainState(terrain, 5))

private fun TurnResult.damageTo(side: SideId) = all<Damage>().filter { it.side == side }.sumOf { it.amount }

private fun TurnResult.failed(side: SideId) = Message(MessageKey.FAILED, side) in events

private fun BattleState.hit(): Int = turn().damageTo(SideId.RIVAL)

class FieldTest {
    @Test
    fun `Rain Dance starts the rain, which counts down to its end after five turns`() {
        var result = duel(plain(SQUIRTLE, "rain-dance", "splash")).turn()
        assertEquals(
            listOf(
                WeatherChanged(FieldPhase.START, Weather.RAIN, 5),
                WeatherChanged(FieldPhase.TURN, Weather.RAIN, 4),
            ),
            result.all<WeatherChanged>(),
        )
        assertEquals(WeatherState(Weather.RAIN, 4), result.state.weather)

        val told = mutableListOf<WeatherChanged>()
        repeat(4) {
            result = BattleEngine.playTurn(
                result.state,
                Action.UseMove("splash"),
                Action.UseMove("splash"),
                Unlucky(),
            )
            told += result.all<WeatherChanged>()
        }
        assertEquals(
            listOf(
                WeatherChanged(FieldPhase.TURN, Weather.RAIN, 3),
                WeatherChanged(FieldPhase.TURN, Weather.RAIN, 2),
                WeatherChanged(FieldPhase.TURN, Weather.RAIN, 1),
                WeatherChanged(FieldPhase.END, Weather.RAIN),
            ),
            told,
        )
        assertNull(result.state.weather)
    }

    @Test
    fun `each weather and terrain move sets its own, and fails when it is already there`() {
        val weathers = mapOf(
            "rain-dance" to Weather.RAIN,
            "sunny-day" to Weather.SUN,
            "sandstorm" to Weather.SANDSTORM,
            "snowscape" to Weather.SNOW,
        )
        for ((move, weather) in weathers) {
            val state = duel(plain(PIKACHU, move), with("water-absorb", SQUIRTLE, "splash"))
            val result = state.turn()
            assertEquals(weather, result.state.weather?.id)
            assertTrue(result.state.turn().failed(SideId.PLAYER))
        }
        val terrains = mapOf("electric-terrain" to Terrain.ELECTRIC, "grassy-terrain" to Terrain.GRASSY)
        for ((move, terrain) in terrains) {
            val result = duel(plain(PIKACHU, move)).turn()
            assertEquals(TerrainState(terrain, 4), result.state.terrain)
            assertEquals(TerrainChanged(FieldPhase.START, terrain, 5), result.all<TerrainChanged>().first())
            assertTrue(result.state.turn().failed(SideId.PLAYER))
        }
    }

    @Test
    fun `a terrain ends after five turns and another one takes its place`() {
        val ending = duel(plain(PIKACHU, "splash")).copy(terrain = TerrainState(Terrain.MISTY, 1)).turn()
        assertEquals(listOf(TerrainChanged(FieldPhase.END, Terrain.MISTY)), ending.all<TerrainChanged>())
        assertNull(ending.state.terrain)

        val replaced = duel(plain(PIKACHU, "electric-terrain")).on(Terrain.GRASSY).turn()
        assertEquals(Terrain.ELECTRIC, replaced.state.terrain?.id)
    }

    @Test
    fun `entry abilities bring their weather or terrain as the battle starts`() {
        val weathers = mapOf(
            "drought" to Weather.SUN,
            "drizzle" to Weather.RAIN,
            "sand-stream" to Weather.SANDSTORM,
            "snow-warning" to Weather.SNOW,
            "primordial-sea" to Weather.HEAVY_RAIN,
            "desolate-land" to Weather.EXTREME_SUN,
            "delta-stream" to Weather.STRONG_WINDS,
        )
        for ((ability, weather) in weathers) {
            val result = BattleEngine.start(
                listOf(with(ability, RATTATA, "splash")),
                listOf(plain(RATTATA, "splash")),
                TRAINER,
                Unlucky(),
            )
            val turns = if (weather.extreme) null else 5
            assertEquals(
                listOf(Ability(SideId.PLAYER, RATTATA, ability), WeatherChanged(FieldPhase.START, weather, turns)),
                result.events,
            )
        }
        val terrains = mapOf(
            "electric-surge" to Terrain.ELECTRIC,
            "grassy-surge" to Terrain.GRASSY,
            "misty-surge" to Terrain.MISTY,
            "psychic-surge" to Terrain.PSYCHIC,
        )
        for ((ability, terrain) in terrains) {
            assertEquals(terrain, duel(with(ability, RATTATA, "splash")).terrain?.id)
        }
    }

    @Test
    fun `an extreme weather has no turns, holds against the others and leaves with who made it`() {
        val state = BattleEngine.start(
            listOf(with("primordial-sea", SQUIRTLE, "splash"), plain(RATTATA, "splash")),
            listOf(plain(CHARMANDER, "sunny-day")),
            TRAINER,
            Unlucky(),
        ).state

        val result = state.turn()
        assertTrue(result.failed(SideId.RIVAL))
        assertEquals(listOf(WeatherChanged(FieldPhase.TURN, Weather.HEAVY_RAIN)), result.all<WeatherChanged>())

        val left = BattleEngine.playTurn(result.state, Action.Switch(1), Action.UseMove("sunny-day"), Unlucky())
        assertEquals(
            listOf(
                WeatherChanged(FieldPhase.END, Weather.HEAVY_RAIN),
                WeatherChanged(FieldPhase.START, Weather.SUN, 5),
                WeatherChanged(FieldPhase.TURN, Weather.SUN, 4),
            ),
            left.all<WeatherChanged>(),
        )
    }

    @Test
    fun `rain and sun change the power of Water and Fire moves`() {
        val water = duel(plain(SQUIRTLE, "water-gun"))
        val fire = duel(plain(CHARMANDER, "ember"))

        assertTrue(water.under(Weather.RAIN).hit() > water.hit())
        assertTrue(water.under(Weather.SUN).hit() < water.hit())
        assertTrue(fire.under(Weather.SUN).hit() > fire.hit())
        assertTrue(fire.under(Weather.RAIN).hit() < fire.hit())
        assertTrue(fire.under(Weather.HEAVY_RAIN).turn().failed(SideId.PLAYER))
        assertTrue(water.under(Weather.EXTREME_SUN).turn().failed(SideId.PLAYER))
    }

    @Test
    fun `Cloud Nine leaves the weather without effects`() {
        val state = duel(plain(SQUIRTLE, "water-gun"), with("cloud-nine", RATTATA, "splash"))
        val rainy = state.under(Weather.RAIN)

        assertEquals(state.hit(), rainy.hit())
        assertEquals(Conditions(), rainy.conditions())
        assertEquals(Weather.RAIN, rainy.turn().state.weather?.id)
    }

    @Test
    fun `strong winds take the weakness of the Flying types away`() {
        val move = Pokedex.move("thunder-shock")
        val user = combatant(plain(PIKACHU, "thunder-shock"))
        val bird = combatant(plain(PIDGEY, "splash"))

        assertEquals(2.0, multiplierOf(move, user, bird))
        assertEquals(1.0, multiplierOf(move, user, bird, Weather.STRONG_WINDS))
    }

    @Test
    fun `the weather changes the accuracy of some moves and of the veiled abilities`() {
        val user = combatant(plain(PIKACHU, "thunder"))
        val target = combatant(plain(RATTATA, "splash"))
        fun accuracy(move: String, weather: Weather, defender: Combatant = target) =
            hitChance(Pokedex.move(move), user, defender, Conditions(weather))

        assertNull(accuracy("thunder", Weather.RAIN))
        assertNull(accuracy("hurricane", Weather.HEAVY_RAIN))
        assertEquals(50, accuracy("thunder", Weather.SUN))
        assertNull(accuracy("blizzard", Weather.SNOW))
        val veiled = combatant(with("sand-veil", RATTATA, "splash"))
        assertEquals(80, accuracy("tackle", Weather.SANDSTORM, veiled))
        val cloaked = combatant(with("snow-cloak", RATTATA, "splash"))
        assertEquals(80, accuracy("tackle", Weather.SNOW, cloaked))
    }

    @Test
    fun `the sun charges Solar Beam at once, other weathers halve it`() {
        val state = duel(plain(BULBASAUR, "solar-beam"))

        val charging = Message(MessageKey.CHARGING_SOLAR_BEAM, SideId.PLAYER)
        assertTrue(charging !in state.under(Weather.SUN).turn().events)
        assertTrue(charging in state.turn().events)
        assertTrue(state.under(Weather.RAIN).hit() < state.hit())
    }

    @Test
    fun `Synthesis, Moonlight and Growth depend on the weather`() {
        fun healed(move: String, weather: Weather?): Int {
            val state = duel(plain(BULBASAUR, move)).withPlayer { it.copy(hp = 1) }
            return (weather?.let { state.under(it) } ?: state).turn().all<Heal>().single().amount
        }
        val max = duel(plain(BULBASAUR, "splash")).player.current.stats.hp

        assertEquals(max / 2, healed("synthesis", null))
        assertEquals(max * 2 / 3, healed("synthesis", Weather.SUN))
        assertEquals(max / 4, healed("moonlight", Weather.RAIN))
        val grown = duel(plain(BULBASAUR, "growth")).under(Weather.SUN).turn()
        assertEquals(listOf(2, 2), grown.all<StatChanged>().map { it.change })
    }

    @Test
    fun `sandstorm toughens Rock types and snow Ice types`() {
        val special = duel(plain(SQUIRTLE, "water-gun"), plain(GEODUDE, "splash"))
        assertTrue(special.under(Weather.SANDSTORM).hit() < special.hit())

        val physical = duel(plain(RATTATA, "tackle"), plain(DEWGONG, "splash"))
        assertTrue(physical.under(Weather.SNOW).hit() < physical.hit())
    }

    @Test
    fun `sandstorm hurts all but Rock, Ground and Steel types and some abilities`() {
        val result = duel(plain(GEODUDE, "splash")).under(Weather.SANDSTORM).turn()
        val rival = result.state.rival.current
        assertEquals(
            listOf(Damage(SideId.RIVAL, rival.stats.hp / 16, rival.hp, DamageSource.SANDSTORM)),
            result.all<Damage>(),
        )

        for (ability in listOf("sand-veil", "sand-rush", "sand-force", "overcoat", "magic-guard")) {
            val sheltered = duel(with(ability, RATTATA, "splash"), plain(GEODUDE, "splash"))
            assertEquals(emptyList(), sheltered.under(Weather.SANDSTORM).turn().all<Damage>(), ability)
        }
    }

    @Test
    fun `the abilities that live off the weather heal, hurt or cure at the end of the turn`() {
        fun end(ability: String, weather: Weather, change: (Combatant) -> Combatant = { it }) =
            duel(with(ability, RATTATA, "splash")).withPlayer { change(it.copy(hp = it.stats.hp / 2)) }
                .under(weather).turn()
        val max = duel(plain(RATTATA, "splash")).player.current.stats.hp

        assertEquals(max / 16, end("rain-dish", Weather.RAIN).all<Heal>().single().amount)
        assertEquals(max / 16, end("ice-body", Weather.SNOW).all<Heal>().single().amount)
        assertEquals(max / 8, end("dry-skin", Weather.RAIN).all<Heal>().single().amount)
        assertEquals(max / 8, end("dry-skin", Weather.SUN).damageTo(SideId.PLAYER))
        val solar = end("solar-power", Weather.SUN)
        assertEquals(max / 8, solar.damageTo(SideId.PLAYER))
        assertEquals(listOf("solar-power"), solar.all<Ability>().map { it.ability })
        val hydrated = end("hydration", Weather.RAIN) { it.copy(status = Status.BURN) }
        assertEquals(listOf(StatusCured(SideId.PLAYER, Status.BURN)), hydrated.all<StatusCured>())
    }

    @Test
    fun `weather abilities raise speed and attack`() {
        val speedy = mapOf(
            "chlorophyll" to Weather.SUN,
            "swift-swim" to Weather.RAIN,
            "sand-rush" to Weather.SANDSTORM,
        )
        for ((ability, weather) in speedy) {
            val holder = combatant(with(ability, RATTATA, "splash"))
            assertEquals(holder.speed() * 2, holder.speed(Conditions(weather)), ability)
        }
        val solar = duel(with("solar-power", SQUIRTLE, "swift"))
        assertTrue(solar.under(Weather.SUN).hit() > solar.hit())
        val force = duel(with("sand-force", GEODUDE, "rock-throw"), plain(SQUIRTLE, "splash"))
        assertTrue(force.under(Weather.SANDSTORM).turn().damageTo(SideId.RIVAL) > force.hit())
    }

    @Test
    fun `the sun keeps statuses off Leaf Guard and nobody freezes`() {
        val wave = duel(plain(PIKACHU, "thunder-wave"), with("leaf-guard", RATTATA, "splash"))
        assertNull(wave.under(Weather.SUN).turn(Lucky()).state.rival.current.status)
        assertEquals(Status.PARALYSIS, wave.turn(Lucky()).state.rival.current.status)

        val target = combatant(plain(RATTATA, "splash"))
        assertTrue(Conditions(Weather.SUN).prevents(Status.FREEZE, target))
    }

    @Test
    fun `terrains power up the moves of those on the ground`() {
        val moves = mapOf(
            Terrain.ELECTRIC to plain(PIKACHU, "thunder-shock"),
            Terrain.GRASSY to plain(BULBASAUR, "vine-whip"),
            Terrain.PSYCHIC to plain(PIKACHU, "confusion"),
        )
        for ((terrain, user) in moves) {
            val state = duel(user)
            assertTrue(state.on(terrain).hit() > state.hit(), terrain.name)
        }
        val dragon = duel(plain(RATTATA, "dragon-breath"), plain(SQUIRTLE, "splash"))
        assertTrue(dragon.on(Terrain.MISTY).hit() < dragon.hit())
        val quake = duel(plain(GEODUDE, "bulldoze"), plain(SQUIRTLE, "splash"))
        assertTrue(quake.on(Terrain.GRASSY).hit() < quake.hit())
    }

    @Test
    fun `Electric and Misty Terrain keep statuses off those on the ground only`() {
        val spore = duel(plain(BULBASAUR, "sleep-powder"), plain(SQUIRTLE, "splash"))
        val asleep = spore.on(Terrain.ELECTRIC).turn(Lucky())
        assertEquals(emptyList(), asleep.all<StatusApplied>())

        val wave = duel(plain(PIKACHU, "thunder-wave"))
        assertNull(wave.on(Terrain.MISTY).turn(Lucky()).state.rival.current.status)

        val bird = duel(plain(PIKACHU, "thunder-wave"), plain(PIDGEY, "splash"))
        assertEquals(Status.PARALYSIS, bird.on(Terrain.MISTY).turn(Lucky()).state.rival.current.status)
    }

    @Test
    fun `Psychic Terrain blocks priority moves against those on the ground`() {
        val quick = duel(plain(RATTATA, "quick-attack")).on(Terrain.PSYCHIC).turn()
        assertTrue(quick.failed(SideId.PLAYER))
        assertEquals(0, quick.damageTo(SideId.RIVAL))

        val bird = duel(plain(RATTATA, "quick-attack"), plain(PIDGEY, "splash")).on(Terrain.PSYCHIC)
        assertTrue(bird.hit() > 0)
    }

    @Test
    fun `Grassy Terrain heals those on the ground, also on its last turn`() {
        val state = duel(plain(RATTATA, "splash"), plain(PIDGEY, "splash"))
            .withPlayer { it.copy(hp = 1) }
            .withRival { it.copy(hp = 1) }
            .copy(terrain = TerrainState(Terrain.GRASSY, 1))
        val result = state.turn()
        val healed = state.player.current.stats.hp / 16

        assertEquals(
            listOf(Heal(SideId.PLAYER, healed, 1 + healed, HealSource.GRASSY_TERRAIN)),
            result.all<Heal>(),
        )
        assertEquals(listOf(TerrainChanged(FieldPhase.END, Terrain.GRASSY)), result.all<TerrainChanged>())
    }

    @Test
    fun `the field is saved with the battle and old battles are still read`() {
        val state = duel(plain(RATTATA, "splash")).under(Weather.RAIN).on(Terrain.GRASSY)
        val saved = Json.encodeToString(state)

        assertEquals(state, Json.decodeFromString<BattleState>(saved))
        assertTrue("\"weather\":{\"id\":\"rain\",\"turns\":5}" in saved)
        assertNotNull(Json.decodeFromString<BattleState>(saved).terrain)
        val old = Json.encodeToString(duel(plain(RATTATA, "splash")))
        assertNull(Json.decodeFromString<BattleState>(old).weather)
        assertEquals(
            "{\"type\":\"weather\",\"phase\":\"start\",\"id\":\"heavyRain\"}",
            Json.encodeToString<BattleEvent>(WeatherChanged(FieldPhase.START, Weather.HEAVY_RAIN)),
        )
    }
}
