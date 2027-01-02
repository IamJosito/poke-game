package dev.pokegame.workshop

import dev.pokegame.shop.BallCatalog
import dev.pokegame.shop.isBall
import dev.pokegame.shop.isBerry
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class WorkshopCatalogTest {
    private val frontend = Json.parseToJsonElement(
        File("../frontend/src/app/Workshop/workshop-catalog.json").readText(),
    ).jsonObject

    @Test
    fun `the materials are the ones of the frontend, in its order`() {
        val materials = frontend.getValue("materials").jsonArray.map { it.jsonPrimitive.content }

        assertEquals(16, materials.size)
        assertEquals(materials, WorkshopCatalog.MATERIALS)
    }

    @Test
    fun `the recipes are the ones of the frontend, in its order`() {
        val recipes = frontend.getValue("recipes").jsonArray.map { it.jsonObject }.map { recipe ->
            Recipe(
                recipe.getValue("ball").jsonPrimitive.content,
                recipe.getValue("yield").jsonPrimitive.int,
                recipe.getValue("grid").jsonArray.map { if (it == JsonNull) null else it.jsonPrimitive.content },
            )
        }

        assertEquals(recipes, WorkshopCatalog.RECIPES)
    }

    @Test
    fun `the recipes of what is not a ball are the ones of the frontend`() {
        val recipes = frontend.getValue("itemRecipes").jsonArray.map { it.jsonObject }.map { recipe ->
            Recipe(
                recipe.getValue("item").jsonPrimitive.content,
                recipe.getValue("yield").jsonPrimitive.int,
                recipe.getValue("grid").jsonArray.map { if (it == JsonNull) null else it.jsonPrimitive.content },
            )
        }

        assertEquals(recipes, WorkshopCatalog.ITEM_RECIPES)
    }

    @Test
    fun `every ball of the game has a recipe but three`() {
        val balls = WorkshopCatalog.RECIPES.map { it.item }

        assertEquals(35, balls.size)
        assertEquals(BallCatalog.BALLS.toSet() - setOf("cherish-ball", "lastrange-ball", "laorigin-ball"), balls.toSet())
        assertTrue(WorkshopCatalog.STARTING_RECIPE in balls)
    }

    @Test
    fun `each recipe has its own shape, made of materials only`() {
        val grids = WorkshopCatalog.RECIPES.map { it.grid }

        assertEquals(grids.size, grids.toSet().size)
        assertTrue(grids.all { grid -> grid.size == 9 && grid.all { it == null || it in WorkshopCatalog.MATERIALS } })
    }

    @Test
    fun `workshop items fit the inventory and are neither balls nor berries`() {
        for (item in WorkshopCatalog.MATERIALS + WorkshopCatalog.RECIPE_ITEMS) {
            assertTrue(item.length <= 32, item)
            assertTrue(!isBall(item), item)
            assertTrue(!isBerry(item), item)
            assertTrue(WorkshopCatalog.isWorkshopItem(item), item)
        }
    }

    @Test
    fun `every recipe can be crafted with one unit per slot`() {
        for (recipe in WorkshopCatalog.RECIPES) {
            val items = WorkshopCatalog.MATERIALS.associateWith { 9 }
            val grid = recipe.grid.map { material -> material?.let { GridSlot(it, 1) } }

            val result = Workshop.craft(items, listOf(recipe.item), grid) as CraftResult.Crafted

            assertEquals(recipe.item, result.item)
            assertEquals(recipe.yield, result.units, recipe.item)
        }
    }
}
