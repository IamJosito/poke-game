package dev.pokegame.wallet

import kotlin.test.Test
import kotlin.test.assertEquals

class RewardsTest {
    @Test
    fun `rewards follow the configuration`() {
        val lines = buildList {
            // Pikachu, Metapod, Bulbasaur, Mewtwo and a species that is not in the game
            for (pokemonId in listOf(25, 11, 1, 150, 999999)) {
                add("story $pokemonId ${rarityOf(pokemonId)} -> ${Rewards.storyCapture(pokemonId, shiny = false, firstOfSpecies = false)}")
            }
            add("story 25 first and shiny -> ${Rewards.storyCapture(25, shiny = true, firstOfSpecies = true)}")
            for (nth in listOf(0, 1, 2, 9, 10, 11, 100)) {
                add("arcade capture $nth -> ${Rewards.arcadeCapture(nth)}")
            }
            add("release -> ${Rewards.release()}")
        }

        assertEquals("""
            story 25 COMMON -> Earnings(total=Money(pokedollars=300, shinyTokens=0), firstCaptureBonus=0, rarity=COMMON, arcade=false, berryBonus=0, effectBonus=0)
            story 11 UNCOMMON -> Earnings(total=Money(pokedollars=900, shinyTokens=0), firstCaptureBonus=0, rarity=UNCOMMON, arcade=false, berryBonus=0, effectBonus=0)
            story 1 RARE -> Earnings(total=Money(pokedollars=1800, shinyTokens=0), firstCaptureBonus=0, rarity=RARE, arcade=false, berryBonus=0, effectBonus=0)
            story 150 LEGENDARY -> Earnings(total=Money(pokedollars=3000, shinyTokens=0), firstCaptureBonus=0, rarity=LEGENDARY, arcade=false, berryBonus=0, effectBonus=0)
            story 999999 COMMON -> Earnings(total=Money(pokedollars=300, shinyTokens=0), firstCaptureBonus=0, rarity=COMMON, arcade=false, berryBonus=0, effectBonus=0)
            story 25 first and shiny -> Earnings(total=Money(pokedollars=800, shinyTokens=1), firstCaptureBonus=500, rarity=COMMON, arcade=false, berryBonus=0, effectBonus=0)
            arcade capture 0 -> Earnings(total=Money(pokedollars=0, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=false, berryBonus=0, effectBonus=0)
            arcade capture 1 -> Earnings(total=Money(pokedollars=50, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=true, berryBonus=0, effectBonus=0)
            arcade capture 2 -> Earnings(total=Money(pokedollars=50, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=true, berryBonus=0, effectBonus=0)
            arcade capture 9 -> Earnings(total=Money(pokedollars=50, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=true, berryBonus=0, effectBonus=0)
            arcade capture 10 -> Earnings(total=Money(pokedollars=50, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=true, berryBonus=0, effectBonus=0)
            arcade capture 11 -> Earnings(total=Money(pokedollars=0, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=false, berryBonus=0, effectBonus=0)
            arcade capture 100 -> Earnings(total=Money(pokedollars=0, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=false, berryBonus=0, effectBonus=0)
            release -> Earnings(total=Money(pokedollars=0, shinyTokens=0), firstCaptureBonus=0, rarity=null, arcade=false, berryBonus=0, effectBonus=0)
        """.trimIndent(), lines.joinToString("\n"))
    }

    @Test
    fun `only meloc adds to a story capture, half of what the capture pays and nothing to the bonus`() {
        val meloc = BerryConfig.berry("pecha-berry")
        val zreza = BerryConfig.berry("cheri-berry")

        // Pikachu is common: 300, and 150 more from meloc
        assertEquals(
            Earnings(Money(300 + 150 + 500), firstCaptureBonus = 500, rarity = Rarity.COMMON, berryBonus = 150),
            Rewards.storyCapture(25, shiny = false, firstOfSpecies = true, berry = meloc),
        )
        assertEquals(Rewards.storyCapture(25, shiny = false, firstOfSpecies = false), Rewards.storyCapture(25, false, false, zreza))
    }

}
