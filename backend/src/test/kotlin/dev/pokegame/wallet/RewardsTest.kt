package dev.pokegame.wallet

import dev.pokegame.support.assertMatchesSnapshot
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
            for (captures in listOf(0, 1, 2, 9, 10, 11, 100)) {
                add("arcade $captures -> ${Rewards.arcadeGame(captures)}")
            }
            add("release -> ${Rewards.release()}")
        }

        assertMatchesSnapshot("wallet-rewards", lines.joinToString("\n"))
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
