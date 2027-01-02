package dev.pokegame.shinyshop

import dev.pokegame.support.TestClock
import dev.pokegame.support.catchWild
import dev.pokegame.support.copies
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.int
import dev.pokegame.support.jsonObject
import dev.pokegame.support.long
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.string
import dev.pokegame.support.withApi
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.get
import io.ktor.client.request.put
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.server.testing.ApplicationTestBuilder
import java.time.Duration
import java.time.Instant
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.jetbrains.exposed.v1.jdbc.Database
import org.jetbrains.exposed.v1.jdbc.transactions.transaction

/** The upgrades for the wild Pokémon. Ash is user 1. */
class WildUpgradesRoutesTest {
    private val catalog = ShinyCatalog.load()

    @Test
    fun `the seven upgrades for the wild ones are on sale`() {
        for (id in listOf(SHINY_CHARM, DEX_RADAR, OLD_WHISTLE, SHINY_CHAIN, ITEM_MAGNET, LURE, LEGENDARY_TRAIL)) {
            assertTrue(catalog[id].available, id)
        }
    }

    @Test
    fun `each upgrade changes what it says, and nothing before it is bought`() = withApi { db ->
        val ash = trainer(db)

        assertEquals(0.01, boosts(db).shinyChance)
        assertEquals(1, boosts(db).missingWeight)
        assertEquals(1, boosts(db).legendaryMultiplier)
        assertEquals(1, boosts(db).itemMultiplier)
        assertNull(boosts(db).lure)
        db.run("INSERT INTO shiny_chains (user_id, pokemon_id, length) VALUES (1, 16, 50)")
        db.run("INSERT INTO wild_lures (user_id, zone, type) VALUES (1, 'pradera', 'dragon')")
        assertEquals(0.01, boosts(db, "pradera").shinyChance)
        assertNull(boosts(db, "pradera").lure)

        db.own(SHINY_CHARM)
        assertEquals(0.05, boosts(db).shinyChance)
        db.own(SHINY_CHAIN)
        // A full chain adds 5 more, however long it is
        assertEquals(0.10, boosts(db).shinyChance, 1e-9)
        db.run("UPDATE shiny_chains SET length = 6")
        assertEquals(0.08, boosts(db).shinyChance, 1e-9)

        db.own(DEX_RADAR)
        db.own(LURE)
        db.own(LEGENDARY_TRAIL)
        db.own(ITEM_MAGNET)
        val all = boosts(db, "pradera")
        assertEquals(2, all.missingWeight)
        assertEquals(setOf(4, 1, 7, 25), all.ownedSpecies)
        assertEquals("dragon" to 2, all.lure to all.lureWeight)
        assertEquals(2, all.legendaryMultiplier)
        assertEquals(2, all.itemMultiplier)
        // Each zone has its own lure
        assertNull(boosts(db, "bosque").lure)
        assertNull(boosts(db).lure)
        assertTrue(ash.isNotEmpty())
    }

    @Test
    fun `only catching another species cuts the chain`() = withApi { db ->
        val ash = trainer(db)
        db.own(SHINY_CHAIN)

        catchWild(ash, db)
        val first = db.chain()
        assertEquals(1, first?.second)

        // The next one met is made the chained species, and catching it makes the chain one longer
        postJson("/api/encounters", "{}", ash)
        val met = db.met()
        db.run("UPDATE shiny_chains SET pokemon_id = $met, length = 4")
        catchLast(ash, db)
        assertEquals(met to 5, db.chain())

        // One that gets away is met and never caught
        postJson("/api/encounters", "{}", ash)
        assertEquals(met to 5, db.chain())

        postJson("/api/encounters", "{}", ash)
        val other = db.met()
        db.run("UPDATE shiny_chains SET pokemon_id = ${other + 1}")
        catchLast(ash, db)
        assertEquals(other to 1, db.chain())
    }

    @Test
    fun `fleeing from a wild battle leaves the chain, which the battle tells`() = withApi { db ->
        val ash = trainer(db)
        db.own(SHINY_CHAIN)
        db.run("INSERT INTO shiny_chains (user_id, pokemon_id, length) VALUES (1, 16, 6)")

        val battle = start(ash, "pradera").jsonObject()
        assertEquals("""{"pokemonId":16,"length":6,"percent":3.0,"full":false}""", battle["chain"].toString())
        postJson("/api/battles/${battle.long("id")}/turn", """{"version":1,"action":{"type":"flee"}}""", ash)

        assertEquals(16 to 6, db.chain())
    }

    @Test
    fun `without the chain nothing is counted nor told`() = withApi { db ->
        val ash = trainer(db)

        catchWild(ash, db)

        assertNull(db.chain())
        assertFalse("chain" in start(ash, "pradera").jsonObject())
    }

    @Test
    fun `without the upgrades the zones say nothing new`() = withApi { db ->
        val ash = trainer(db)

        val zones = zones(ash)

        assertFalse("lures" in zones)
        assertFalse("whistlesLeft" in zones)
        val notOwned = """409 {"error":"That upgrade is not yours","code":"NOT_OWNED"}"""
        assertEquals(notOwned, lure(ash, "pradera", "dragon"))
        assertEquals(notOwned, whistle(ash, "pradera"))
        assertEquals(notOwned, start(ash, "pradera", 25).describe())
    }

    @Test
    fun `a lure is of one type per zone, changed at will`() = withApi { db ->
        val ash = trainer(db)
        db.own(LURE)
        db.run("INSERT INTO reputation (user_id, level) VALUES (1, 8)")

        assertEquals("204", lure(ash, "pradera", "dragon"))
        assertEquals("204", lure(ash, "pradera", "ghost"))
        assertEquals("204", lure(ash, "bosque", "fire"))

        assertContains(zones(ash)["lures"].toString(), """"pradera":"ghost"""")
        assertContains(zones(ash)["lures"].toString(), """"bosque":"fire"""")
        val badType = """400 {"error":"That type cannot be a lure there","code":"BAD_TYPE"}"""
        assertEquals(badType, lure(ash, "pradera", "normal"))
        assertEquals(badType, lure(ash, "pradera", "shadow"))
        assertEquals("""409 {"error":"That zone is not open yet","code":"ZONE_CLOSED"}""", lure(ash, "dragon", "fire"))
        assertEquals("""404 {"error":"There is no such zone","code":"NO_ZONE"}""", lure(ash, "jungla", "fire"))
    }

    @Test
    fun `the whistle calls a species of the Pokédex that comes out in the zone, never a legendary one`() = withApi { db ->
        val ash = trainer(db)
        db.own(OLD_WHISTLE)
        // A Mewtwo and a Dragonite, which needs level 55
        giveCopies(ash, listOf(150, 149))

        assertEquals("""200 {"species":[1,4,7,25]}""", whistle(ash, "pradera"))
        val bad = """400 {"error":"The whistle cannot call that species there","code":"BAD_SPECIES"}"""
        for (species in listOf(16, 150, 149, 9999)) {
            assertEquals(bad, start(ash, "pradera", species).describe(), "$species")
        }
        // Nor without a zone, or against trainers
        assertEquals(bad, postJson("/api/battles", """{"mode":"wild","species":25}""", ash).describe())
        assertEquals(bad, postJson("/api/battles", """{"mode":"story","zone":"pradera","species":25}""", ash).describe())
        // Nothing of the above spent it
        assertEquals(1, zones(ash).int("whistlesLeft"))

        val battle = start(ash, "pradera", 25).jsonObject()

        val wild = (battle["rival"]!!.jsonObject["members"] as JsonArray).single().jsonObject
        assertEquals(25, wild.int("pokemonId"))
        assertTrue(wild.int("level") in 2..8)
        assertEquals(0, zones(ash).int("whistlesLeft"))
    }

    @Test
    fun `the whistle is blown once a day, which changes at midnight in Spain`() {
        // 23:59 in Madrid, in winter
        val clock = TestClock(Instant.parse("2026-12-07T22:59:00Z"))
        withApi(clock) { db ->
            val ash = trainer(db)
            db.own(OLD_WHISTLE)
            val used = """409 {"error":"The whistle is already used today","code":"WHISTLE_USED"}"""

            assertEquals(HttpStatusCode.Created, start(ash, "pradera", 25).status)
            assertEquals(used, start(ash, "pradera", 25).describe())

            clock.advance(Duration.ofMinutes(1))

            assertEquals(1, zones(ash).int("whistlesLeft"))
            assertEquals(HttpStatusCode.Created, start(ash, "pradera", 7).status)
            assertEquals(used, start(ash, "pradera", 7).describe())
        }
    }

    @Test
    fun `two uses at once spend the whistle once`() = withApi { db ->
        val ash = trainer(db)
        db.own(OLD_WHISTLE)

        val answers = coroutineScope { List(6) { async { start(ash, "pradera", 25).status } }.awaitAll() }

        assertEquals(1, answers.count { it == HttpStatusCode.Created })
        assertEquals(5, answers.count { it == HttpStatusCode.Conflict })
    }

    @Test
    fun `the reset of an account forgets the lures, the whistle and the chain`() = withApi { db ->
        trainer(db)
        db.own(SHINY_CHAIN)
        db.run("INSERT INTO shiny_chains (user_id, pokemon_id, length) VALUES (1, 16, 6)")
        db.run("INSERT INTO wild_lures (user_id, zone, type) VALUES (1, 'pradera', 'dragon')")
        db.run("INSERT INTO whistle_uses (user_id, used_on, uses) VALUES (1, '2026-12-07', 1)")

        transaction(Database.connect(db)) { forgetWildUpgrades(1) }

        for (table in listOf("shiny_chains", "wild_lures", "whistle_uses")) {
            assertEquals(0, db.count(table), table)
        }
    }

    private fun boosts(db: DataSource, zone: String? = null) =
        transaction(Database.connect(db)) { catalog.wildBoostsOf(1, zone) }

    /** An account with a Charmander, a Bulbasaur, a Squirtle and a Pikachu as its team */
    private suspend fun ApplicationTestBuilder.trainer(db: DataSource): String {
        val token = registerAndGetToken("ash")
        giveCopies(token, listOf(4, 1, 7, 25))
        val ids = client.get("/api/captures/copies") { bearerAuth(token) }.jsonObject().copies().map { it.long("id") }
        client.put("/api/captures/team") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"copyIds":$ids}""")
        }
        return token
    }

    private suspend fun ApplicationTestBuilder.start(token: String, zone: String, species: Int? = null) = postJson(
        "/api/battles",
        """{"mode":"wild","zone":"$zone"${species?.let { ""","species":$it""" } ?: ""}}""",
        token,
    )

    private suspend fun ApplicationTestBuilder.zones(token: String): JsonObject =
        client.get("/api/battles/zones") { bearerAuth(token) }.jsonObject()

    private suspend fun ApplicationTestBuilder.whistle(token: String, zone: String) =
        client.get("/api/battles/zones/$zone/whistle") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.lure(token: String, zone: String, type: String) =
        client.put("/api/battles/zones/$zone/lure") {
            bearerAuth(token)
            contentType(ContentType.Application.Json)
            setBody("""{"type":"$type"}""")
        }.describe()

    /** Catches the encounter that waits, without the item it may hold */
    private suspend fun ApplicationTestBuilder.catchLast(token: String, db: DataSource) {
        db.run("UPDATE encounters SET held_item = NULL WHERE used_at IS NULL")
        val id = db.value("SELECT id FROM encounters WHERE used_at IS NULL")
        client.put("/api/captures/encounter/$id") { bearerAuth(token) }
    }

    private fun DataSource.met(): Int = checkNotNull(
        Regex(""""pokemonId":(\d+)""").find(checkNotNull(value("SELECT pokemon FROM encounters WHERE used_at IS NULL"))),
    ).groupValues[1].toInt()

    private fun DataSource.own(upgrade: String) =
        run("INSERT INTO shiny_upgrades (user_id, upgrade_id, bought_at) VALUES (1, '$upgrade', now())")

    private fun DataSource.chain(): Pair<Int, Int>? =
        value("SELECT pokemon_id || ' ' || length FROM shiny_chains")?.split(' ')?.let { it[0].toInt() to it[1].toInt() }

    private fun DataSource.count(table: String) = checkNotNull(value("SELECT count(*) FROM $table")).toInt()

    private fun DataSource.value(sql: String): String? = connection.use { connection ->
        connection.createStatement().use { statement ->
            statement.executeQuery(sql).use { if (it.next()) it.getString(1) else null }
        }
    }

    private fun DataSource.run(sql: String) {
        connection.use { connection -> connection.createStatement().use { it.execute(sql) } }
    }
}
