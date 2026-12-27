package dev.pokegame.wallet

import dev.pokegame.pokedex.Pokedex
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

/** The frontend sells and applies the berries with its own copy of the catalog: this test checks it agrees with the server. */
class BerryConfigTest {
    private val config = Json.parseToJsonElement(File("../frontend/src/app/shared/Wallet/berries.json").readText()).jsonObject

    @Test
    fun `the berries of the frontend are the ones the server sells and applies`() {
        val berries = config.getValue("berries").jsonArray.map { element ->
            val berry = element.jsonObject
            Berry(
                berry.getValue("id").jsonPrimitive.content,
                berry.getValue("price").jsonPrimitive.long,
                BerryEffect.entries.single { it.id == berry.getValue("effect").jsonPrimitive.content },
                berry["type"]?.jsonPrimitive?.content,
            )
        }

        assertEquals(BerryConfig.BERRIES, berries)
        assertEquals(BerryConfig.DURATION.seconds, config.getValue("durationSeconds").jsonPrimitive.long)
        assertEquals(BerryConfig.MONEY_BONUS_PERCENT, config.getValue("moneyBonusPercent").jsonPrimitive.long)
    }

    @Test
    fun `there are 22 berries, four of their own and one for each type`() {
        val types = BerryConfig.BERRIES.mapNotNull { it.type }

        assertEquals(22, BerryConfig.BERRIES.size)
        assertEquals(18, types.toSet().size)
        assertEquals(BerryConfig.BERRIES.size, BerryConfig.BERRIES.map { it.id }.toSet().size)
        assertEquals(setOf(BerryEffect.MORE_OF_A_TYPE), BerryConfig.BERRIES.filter { it.type != null }.map { it.effect }.toSet())
    }

    @Test
    fun `the app knows the same species, legendary ones and capture rates as the server`() {
        val species = Json.parseToJsonElement(File("../frontend/src/app/catalog/species.json").readText()).jsonObject
        fun numbers(field: String) = species.getValue(field).jsonArray.map { it.jsonPrimitive.int }

        assertEquals(Pokedex.species.size, species.getValue("count").jsonPrimitive.int)
        assertEquals(Pokedex.species.filter { it.legendary }.map { it.id }, numbers("legendaries"))
        assertEquals(Pokedex.species.map { it.captureRate }, numbers("captureRates"))
    }
}
