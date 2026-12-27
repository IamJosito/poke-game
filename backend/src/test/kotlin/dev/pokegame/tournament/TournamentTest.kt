package dev.pokegame.tournament

import dev.pokegame.battle.Difficulty
import dev.pokegame.battle.OpponentKind
import dev.pokegame.battle.TournamentMatch
import dev.pokegame.battle.TrainerCategory
import dev.pokegame.battle.givesRares
import dev.pokegame.battle.tournamentRival
import dev.pokegame.items.HeldItemCatalog
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.support.string
import java.io.File
import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject

class TournamentTest {
    private val tournament = Tournament.load()
    private val file = File("src/main/resources/tournament/tournament.json").readText()

    @Test
    fun `the rivals are of the classes with a sprite and have a name of their own, of nobody of the franchise`() {
        val rivals = Json.parseToJsonElement(File("../frontend/src/app/Trainer/catalog/rivals.json").readText()).jsonObject
        fun list(name: String) = (rivals.getValue(name) as JsonArray).map { it.jsonObject }
        val npcs = list("npcs")
        assertEquals(npcs.map { it.string("id") }.toSet(), tournament.trainers.map { it.name }.toSet())
        assertEquals(listOf("EXPERT"), npcs.filter { (it["sprites"] as JsonArray).size > 1 }.map { it.string("id") })
        val famous = listOf("leaders", "eliteFour", "champions").flatMap(::list)
            .flatMap { it.getValue("name").jsonObject.let { name: JsonObject -> listOf(name.string("es"), name.string("en")) } }
        assertEquals(emptySet(), famous.toSet() intersect tournament.names.toSet())

        repeat(200) { seed ->
            val run = tournament.draw(Random(seed))
            assertEquals(ENTRANTS, run.entrants.size)
            val player = run.entrants[PLAYER]
            assertEquals(null to null, player.name to player.category)
            val others = run.entrants - player
            assertEquals(ENTRANTS - 1, others.map { it.name }.toSet().size)
            assertTrue(others.groupBy { it.category }.values.all { it.size <= 2 })
            assertTrue(others.filter { it.woman }.all { it.category == TrainerCategory.EXPERT })
            assertTrue(others.none { it.name == null })
        }
    }

    @Test
    fun `every team has 6 different Pokemon at level 50 in their last form, with four moves they can learn and an item`() {
        val seen = mutableSetOf<Int>()
        repeat(1500) { seed ->
            val team = lentTeam(Random(seed))
            assertEquals(6, team.map { it.pokemonId }.toSet().size)
            assertEquals(6, team.mapNotNull { it.heldItem }.toSet().size)
            for (pokemon in team) {
                val species = Pokedex.species(pokemon.pokemonId)
                seen += species.id
                assertFalse(species.legendary || species.evolves, species.name)
                assertEquals(TOURNAMENT_LEVEL, pokemon.level)
                assertEquals(4, pokemon.moves.toSet().size, "${species.name} ${pokemon.moves}")
                val known = Pokedex.learnableMoves(species.id, TOURNAMENT_LEVEL) + Pokedex.movesAt(species.id, TOURNAMENT_LEVEL)
                assertTrue(known.containsAll(pokemon.moves), "${species.name} ${pokemon.moves}")
                val attacks = pokemon.moves.map(Pokedex::move).filter { it.power != null }
                assertTrue(attacks.size >= 2, "${species.name} ${pokemon.moves}")
                assertTrue(attacks.any { it.type in species.types }, "${species.name} ${pokemon.moves}")
                assertTrue(species.abilities.any { it.id == pokemon.ability })
                assertTrue(HeldItemCatalog.item(checkNotNull(pokemon.heldItem)) != null)
                assertTrue(pokemon.moves.none { it == "pay-day" })
            }
        }
        // Anybody can come out
        assertEquals(LENT_SPECIES.map { it.id }.toSet(), seen)
        assertTrue(seen.size > 200)
    }

    @Test
    fun `the winners go on by pairs until the final, and what is not played is not known`() {
        val drawn = tournament.draw(Random(1))
        assertEquals(1 to 1, drawn.round to drawn.rival)
        assertEquals(listOf(8, 4, 2, 1), drawn.bracket.map { it.size })
        assertEquals(BracketBattle(14, 15, null), drawn.bracket[0].last())
        assertEquals(setOf(BracketBattle(null, null, null)), drawn.bracket.drop(1).flatten().toSet())
        assertTrue((0 until ENTRANTS).none(drawn::isOut))

        var run = drawn
        for (round in 1..ROUNDS) {
            assertEquals(round, run.round)
            assertEquals(ENTRANTS shr (round - 1), (0 until ENTRANTS).count { !run.isOut(it) })
            assertFalse(run.isOut(PLAYER) || run.isOut(run.rival))
            val rival = run.rival
            run = run.won(tournament.money(round), Random(round))
            assertTrue(run.isOut(rival))
            assertEquals(BracketBattle(PLAYER, rival, PLAYER), run.bracket[round - 1][0])
            assertTrue(run.bracket[round - 1].all { it.winner == it.one || it.winner == it.two })
        }
        assertEquals(100 + 140 + 190 + 370, run.earned)
        assertEquals(1, (0 until ENTRANTS).count { !run.isOut(it) })

        val second = drawn.won(100, Random(3))
        val lost = second.lostBracket()
        assertEquals(second.rival, lost[1][0].winner)
        assertTrue(lost[1].drop(1).all { it.winner == null })
        assertEquals(second.bracket[0], lost[0])
    }

    @Test
    fun `the stronger team wins most of the battles nobody plays, but not all`() {
        val teams = List(40) { lentTeam(Random(it)) }
            .sortedBy { team -> team.sumOf { Pokedex.species(it.pokemonId).baseStats.total } }
        val wins = (0 until 1000).count { beats(teams.last(), teams.first(), Random(it)) }
        assertTrue(wins in 700..999, "$wins")
        val even = (0 until 1000).count { beats(teams[0], teams[0], Random(it)) }
        assertTrue(even in 430..570, "$even")
    }

    @Test
    fun `the rival plays at very hard and, in the final, as a leader`() {
        var run = tournament.draw(Random(5))
        for (round in 1..ROUNDS) {
            val (team, rules) = tournamentRival(run)
            val entrant = run.entrants[run.rival]
            assertEquals(entrant.team, team)
            assertEquals(entrant.category, rules.trainer)
            assertEquals(TournamentMatch(round, run.rival, entrant.name!!, entrant.woman), rules.tournament)
            assertEquals(if (round == ROUNDS) Difficulty.BOSS else Difficulty.VERY_HARD, rules.difficulty)
            assertEquals(OpponentKind.TRAINER, rules.opponent)
            assertFalse(rules.givesExperience || rules.canFlee || rules.givesRares)
            assertEquals(null, rules.catching)
            run = run.won(1, Random(round))
        }
    }

    @Test
    fun `a table that does not add up is not loaded`() {
        for ((right, wrong) in listOf(
            "[100, 140, 190]" to "[100, 140]",
            "\"money\": 370" to "\"money\": 0",
            "\"YOUNGSTER\", \"BUG_CATCHER\", \"HIKER\"," to "",
            "\"Iván\"" to "\"Marta\"",
        )) {
            assertTrue(right in file, right)
            assertFailsWith<IllegalArgumentException>(wrong) { Tournament.parse(file.replace(right, wrong)) }
        }
    }
}
