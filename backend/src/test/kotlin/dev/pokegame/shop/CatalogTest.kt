package dev.pokegame.shop

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The server keeps its own copy of the prices: these tests check it agrees with the frontend. */
class CatalogTest {
    private val catalogs = File("../frontend/src/app/Trainer/catalog")

    private fun pricesOf(file: String, list: String): Map<String, Long> =
        Json.parseToJsonElement(catalogs.resolve(file).readText()).jsonObject.getValue(list).jsonArray
            .map { it.jsonObject }
            .associate { it.getValue("id").jsonPrimitive.content to it.getValue("price").jsonPrimitive.int.toLong() }
            .filterValues { it > 0 }

    private fun idsOf(file: String, list: String): List<String> =
        Json.parseToJsonElement(catalogs.resolve(file).readText()).jsonObject.getValue(list).jsonArray
            .map { it.jsonObject.getValue("id").jsonPrimitive.content }

    @Test
    fun `card style prices are the ones of the frontend`() {
        assertEquals(pricesOf("card-styles.json", "styles"), CosmeticCatalog.CARD_STYLE_PRICES)
    }

    @Test
    fun `the themes and their prices are the ones of the frontend`() {
        val themes = Json.parseToJsonElement(catalogs.resolve("themes.json").readText()).jsonObject.getValue("themes").jsonArray
            .map { it.jsonObject }
            .map { it.getValue("id").jsonPrimitive.content to it.getValue("price").jsonPrimitive.int.toLong() }

        // In the same order, which is the one of the shelf
        assertEquals(CosmeticCatalog.THEMES.toList(), themes)
        assertEquals(pricesOf("themes.json", "themes"), CosmeticCatalog.THEME_PRICES)
    }

    @Test
    fun `sound style prices are the ones of the frontend`() {
        assertEquals(pricesOf("sound-styles.json", "styles"), CosmeticCatalog.SOUND_STYLE_PRICES)
    }

    @Test
    fun `trainer sprite prices are the ones of the frontend`() {
        assertEquals(pricesOf("trainer-sprites.json", "sprites"), CosmeticCatalog.TRAINER_SPRITE_PRICES)
    }

    @Test
    fun `trainers can wear the sprites of the frontend and none of the rivals`() {
        assertEquals(idsOf("trainer-sprites.json", "sprites"), CosmeticCatalog.TRAINER_SPRITES.keys.toList())
        assertEquals(40, CosmeticCatalog.TRAINER_SPRITES.size)

        val rivals = idsOf("rival-sprites.json", "sprites")
        assertTrue(rivals.isNotEmpty())
        assertEquals(emptyList(), rivals.filter { it in CosmeticCatalog.TRAINER_SPRITES })
    }

    @Test
    fun `ball prices and gift rules are the ones of the frontend`() {
        val shop = Json.parseToJsonElement(File("../frontend/src/app/Shop/ball-prices.json").readText()).jsonObject
        val prices = shop.getValue("balls").jsonArray.map { it.jsonObject }
            .map { it.getValue("id").jsonPrimitive.content to it.getValue("price").jsonPrimitive.int.toLong() }

        // In the same order, which is the one of the shelf
        assertEquals(ShopConfig.BALL_PRICES.toList(), prices)
        assertEquals(ShopConfig.BALLS_FOR_A_GIFT, shop.getValue("ballsForAGift").jsonPrimitive.int)
        assertEquals(ShopConfig.GIFT_BALL, shop.getValue("giftBall").jsonPrimitive.content)
        assertEquals(ShopConfig.MAX_QUANTITY, shop.getValue("maxQuantity").jsonPrimitive.int)
    }

    @Test
    fun `throw effects, their prices and bonuses are the ones of the frontend`() {
        val json = Json.parseToJsonElement(File("../frontend/src/app/Shop/ball-effects.json").readText()).jsonObject
        val effects = json.getValue("effects").jsonArray.map { it.jsonObject }

        // One effect per ball, in the order of the balls, and each one its ball's id
        assertEquals(BallCatalog.BALLS, effects.map { it.getValue("id").jsonPrimitive.content })
        assertEquals(BallCatalog.BALLS, effects.map { it.getValue("ball").jsonPrimitive.content })
        assertEquals(
            BallEffects.LEVELS.values.toList(),
            effects.map { it.getValue("level").jsonPrimitive.int },
        )
        fun byLevel(field: String) = json.getValue(field).jsonObject.map { (level, value) -> level.toInt() to value.jsonPrimitive.int }
        assertEquals(ShopConfig.EFFECT_PRICES.map { (level, price) -> level to price.toInt() }, byLevel("prices"))
        assertEquals(ShopConfig.EFFECT_BONUS_PERCENT.toList(), byLevel("bonus"))
        assertEquals(listOf(0, 6_000, 15_000, 30_000), byLevel("prices").map { it.second })
    }

    @Test
    fun `the server knows the 38 balls of the frontend catalog, in its order`() {
        val source = File("../frontend/src/app/Minigames/CircleCatch/balls/ball-catalog.ts").readText()
        val balls = Regex("""\bball\(\s*\d+,\s*'([a-z0-9-]+)'""").findAll(source).map { it.groupValues[1] }.toList()

        assertEquals(38, balls.size)
        assertEquals(balls, BallCatalog.BALLS)
        assertTrue(BallCatalog.isGameItem("master-ball"))
        assertTrue(BallCatalog.isGameItem("oran-berry").not())
        assertTrue(BallCatalog.isGameItem("pecha-berry"))
    }

    @Test
    fun `every ball on sale and the gift one exist in the game`() {
        val balls = File("../frontend/src/app/Minigames/CircleCatch/balls/ball-catalog.ts").readText()

        for (ball in ShopConfig.BALL_PRICES.keys + ShopConfig.GIFT_BALL + ShopConfig.BASIC_BALL) {
            assertTrue("'$ball'" in balls, "$ball is not in the ball catalog")
        }
    }
}
