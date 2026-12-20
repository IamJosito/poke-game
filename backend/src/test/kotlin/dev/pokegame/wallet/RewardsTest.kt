package dev.pokegame.wallet

import dev.pokegame.support.testGuestWallets
import java.util.UUID
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class RewardsTest {
    @Test
    fun `rewards follow the configuration`() {
        val lines = buildList {
            // Pikachu, Metapod, Bulbasaur, Mewtwo and a species beyond the first generation
            for (pokemonId in listOf(25, 11, 1, 150, 152)) {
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
            story 152 COMMON -> Earnings(total=Money(pokedollars=300, shinyTokens=0), firstCaptureBonus=0, rarity=COMMON, arcade=false, berryBonus=0, effectBonus=0)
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

    @Test
    fun `a guest wallet keeps its active berry, and one that is not of the shop is not read`() {
        val berry = dev.pokegame.shop.ActiveBerry("pecha-berry", java.time.Instant.parse("2026-12-07T10:03:00Z"))
        val wallet = GuestWallet(UUID.randomUUID(), Money(), emptySet(), mapOf("pecha-berry" to 1), activeBerry = berry)
        val unknown = testGuestWallets.sign(wallet.copy(activeBerry = berry.copy(id = "oran-berry")))

        assertEquals(wallet, testGuestWallets.read(testGuestWallets.sign(wallet)))
        assertNull(testGuestWallets.read(unknown))
    }

    @Test
    fun `a guest wallet comes back as it was signed`() {
        val wallet = GuestWallet(UUID.randomUUID(), Money(1_200, 2), setOf(25, 1))

        assertEquals(wallet, testGuestWallets.read(testGuestWallets.sign(wallet)))
    }

    @Test
    fun `a guest wallet signed with another key or with nonsense in it is not read`() {
        val wallet = GuestWallet(UUID.randomUUID(), Money(1_200), setOf(25))
        val other = GuestWalletSigner("another-key-only-for-these-tests-0123")
        val negative = testGuestWallets.sign(GuestWallet(UUID.randomUUID(), Money(-1), emptySet()))
        val unknownSpecies = testGuestWallets.sign(GuestWallet(UUID.randomUUID(), Money(), setOf(2000)))

        assertNull(testGuestWallets.read(other.sign(wallet)))
        assertNull(testGuestWallets.read(negative))
        assertNull(testGuestWallets.read(unknownSpecies))
        assertNull(testGuestWallets.read("no-dot"))
        assertNull(testGuestWallets.read("a.b.c"))
        assertNull(testGuestWallets.read("!!!.???"))
        assertNull(testGuestWallets.read("x".repeat(20_000) + ".y"))
    }
}
