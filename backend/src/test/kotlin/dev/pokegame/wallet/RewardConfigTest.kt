package dev.pokegame.wallet

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals

/** The frontend explains the rewards with its own copy of them: this test checks it agrees with the server. */
class RewardConfigTest {
    private val rewards = Json.parseToJsonElement(File("../frontend/src/app/shared/Wallet/rewards.json").readText()).jsonObject

    private fun amount(name: String) = rewards.getValue(name).jsonPrimitive.long

    @Test
    fun `the rewards explained in the frontend are the ones the server pays`() {
        val story = rewards.getValue("storyCapture").jsonObject
            .mapKeys { (rarity, _) -> Rarity.valueOf(rarity.uppercase()) }
            .mapValues { (_, amount) -> amount.jsonPrimitive.long }

        assertEquals(RewardConfig.STORY_CAPTURE, story)
        assertEquals(RewardConfig.FIRST_CAPTURE_BONUS, amount("firstCaptureBonus"))
        assertEquals(RewardConfig.SHINY_TOKENS, rewards.getValue("shinyTokens").jsonPrimitive.int)
        assertEquals(RewardConfig.RELEASE, amount("release"))
        assertEquals(RewardConfig.ARCADE_PER_CAPTURE, amount("arcadePerCapture"))
        assertEquals(RewardConfig.ARCADE_MIN, amount("arcadeMin"))
        assertEquals(RewardConfig.ARCADE_MAX, amount("arcadeMax"))
    }
}
