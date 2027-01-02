package dev.pokegame.captures

import dev.pokegame.support.FixedRandom
import dev.pokegame.support.buyUpgrade
import dev.pokegame.support.describe
import dev.pokegame.support.giveCopies
import dev.pokegame.support.giveItem
import dev.pokegame.support.items
import dev.pokegame.support.postJson
import dev.pokegame.support.registerAndGetToken
import dev.pokegame.support.withApi
import dev.pokegame.workshop.WorkshopCatalog
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.delete
import io.ktor.server.testing.ApplicationTestBuilder
import javax.sql.DataSource
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals

/** The recycling of the shiny token shop: releasing gives a material of the Workshop. Ash is user 1. */
class RecyclingTest {
    @Test
    fun `releasing one gives a material and says which`() = withApi(random = FixedRandom()) { db ->
        val ash = player(db)

        assertEquals(
            """200 {"pokemonId":25,"quantity":3,"recycled":{"materials":[{"itemId":"red-apricorn","quantity":1}],"lost":0}}""",
            release(ash, 1),
        )
        assertEquals("red-apricorn 1", db.items())
    }

    @Test
    fun `releasing several gives one material for each`() = withApi(random = FixedRandom()) { db ->
        val ash = player(db)
        db.giveItem("red-apricorn", 998)

        val answer = releaseMany(ash, "[1,2,3]")

        // The second and third no longer fit in the first material
        assertContains(
            answer,
            """"recycled":{"materials":[{"itemId":"red-apricorn","quantity":1},{"itemId":"blue-apricorn","quantity":2}],"lost":0}""",
        )
        assertEquals("blue-apricorn 2, red-apricorn 999", db.items())
    }

    @Test
    fun `with the inventory full it releases all the same and says so`() = withApi { db ->
        val ash = player(db)
        WorkshopCatalog.MATERIALS.forEach { db.giveItem(it, 999) }

        assertEquals(
            """200 {"pokemonId":25,"quantity":3,"recycled":{"materials":[],"lost":1}}""",
            release(ash, 1),
        )
    }

    @Test
    fun `a refused release gives nothing`() = withApi { db ->
        val ash = player(db)

        assertEquals("""404 {"error":"That copy does not exist"}""", releaseMany(ash, "[1,99]"))
        assertEquals("", db.items())
    }

    @Test
    fun `without it nothing is given`() = withApi { db ->
        val ash = registerAndGetToken("ash")
        giveCopies(ash, listOf(25, 25))

        assertEquals("""200 {"pokemonId":25,"quantity":1}""", release(ash, 1))
        assertEquals("", db.items())
    }

    private suspend fun ApplicationTestBuilder.player(db: DataSource): String {
        val ash = registerAndGetToken("ash")
        giveCopies(ash, List(4) { 25 })
        buyUpgrade(ash, db, "recycling")
        return ash
    }

    private suspend fun ApplicationTestBuilder.release(token: String, id: Long) =
        client.delete("/api/captures/copies/$id") { bearerAuth(token) }.describe()

    private suspend fun ApplicationTestBuilder.releaseMany(token: String, ids: String) =
        postJson("/api/captures/copies/release", """{"copyIds":$ids}""", token).describe()
}
