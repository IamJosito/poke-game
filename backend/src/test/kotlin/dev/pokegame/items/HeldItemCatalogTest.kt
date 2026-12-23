package dev.pokegame.items

import dev.pokegame.shop.ShopConfig
import dev.pokegame.wallet.BerryConfig
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json

class HeldItemCatalogTest {
    private val items = HeldItemCatalog.ITEMS

    @Test
    fun `the frontend has the same catalog`() {
        val copy = File("../frontend/src/app/catalog/held-items.json").readText()

        assertEquals(items, Json.decodeFromString<List<HeldItem>>(copy))
    }

    @Test
    fun `every family has its items, each one once`() {
        assertEquals(
            mapOf(
                "type-booster" to 18, "incense" to 7, "plate" to 17, "gem" to 18, "offense" to 18, "defense" to 14,
                "recovery" to 7, "stat-raiser" to 9, "field" to 11, "tactical" to 8, "drawback" to 13,
                "species" to 42, "reward" to 3, "status-berry" to 7, "healing-berry" to 8, "type-berry" to 18,
                "pinch-berry" to 9, "reaction-berry" to 5,
            ),
            items.groupingBy { it.family }.eachCount(),
        )
        assertEquals(items.size, items.map { it.id }.toSet().size)
        assertTrue(items.all { it.id.length <= 32 })
        assertEquals(items.filter { it.family.endsWith("-berry") }, items.filter { HeldItemCatalog.isBerry(it.id) })
    }

    @Test
    fun `every item is named and described in both languages`() {
        val texts = items.flatMap { listOf(it.name.es, it.name.en, it.description.es, it.description.en) }

        assertTrue(texts.none { it.isBlank() })
        assertEquals("Restos", HeldItemCatalog.item("leftovers")?.name?.es)
        assertEquals("Leftovers", HeldItemCatalog.item("leftovers")?.name?.en)
        assertEquals("leftovers.png", HeldItemCatalog.item("leftovers")?.icon)
    }

    @Test
    fun `the 13 rare ones are not sold and the rest cost what their group does`() {
        val rare = setOf(
            "leftovers", "focus-sash", "life-orb", "choice-band", "choice-specs", "choice-scarf", "assault-vest",
            "eviolite", "rocky-helmet", "heavy-duty-boots", "weakness-policy", "black-sludge", "expert-belt",
        )
        assertEquals(rare, items.filter { it.rarity == ItemRarity.RARE }.map { it.id }.toSet())
        assertEquals(rare, items.filter { it.price == null }.map { it.id }.toSet())

        val sold = items.filter { it.price != null && !HeldItemCatalog.isBerry(it.id) }.groupBy { it.family }
        val cheap = mapOf("gem" to 3_000L, "type-booster" to 4_000L, "incense" to 4_000L, "plate" to 4_000L)
        for ((family, group) in sold) {
            assertEquals(setOf<Long?>(cheap[family] ?: 10_000), group.map { it.price }.toSet(), family)
        }
    }

    @Test
    fun `the berries of the capture are the same ones and the new ones have their prices`() {
        val berries = items.filter { HeldItemCatalog.isBerry(it.id) }.associate { it.id to it.price }
        val old = BerryConfig.BERRIES.associate { it.id to it.price }

        assertEquals(old, berries.filterKeys { it in old })
        val new = berries - old.keys
        assertEquals(
            mapOf(
                "oran-berry" to 600L, "aspear-berry" to 800L, "persim-berry" to 800L, "leppa-berry" to 1_000L,
                "sitrus-berry" to 1_500L, "figy-berry" to 1_500L, "wiki-berry" to 1_500L, "mago-berry" to 1_500L,
                "aguav-berry" to 1_500L, "iapapa-berry" to 1_500L, "lum-berry" to 2_500L,
            ),
            new.filterValues { it != 2_000L },
        )
        assertEquals(25, new.size)
    }

    @Test
    fun `what comes later or is not to hold is out`() {
        val out = listOf("red-orb", "blue-orb", "exp-share", "venusaurite", "potion", "razz-berry", ShopConfig.BASIC_BALL)

        for (id in out) assertNull(HeldItemCatalog.item(id), id)
    }
}
