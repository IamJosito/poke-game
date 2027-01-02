package dev.pokegame.users

import dev.pokegame.ErrorResponse
import dev.pokegame.sessions.SessionRepository
import dev.pokegame.sessions.requireUserId
import dev.pokegame.shinyshop.ShinyCosmetics
import dev.pokegame.shinyshop.ShinyShopRepository
import dev.pokegame.shop.CosmeticCatalog
import dev.pokegame.shop.InventoryRepository
import dev.pokegame.shop.ItemKind
import dev.pokegame.shop.Shop
import io.ktor.http.HttpStatusCode
import io.ktor.server.request.receive
import io.ktor.server.response.respond
import io.ktor.server.routing.Route
import io.ktor.server.routing.patch
import kotlinx.serialization.Serializable

/** Only what is sent changes. */
@Serializable
class TrainerRequest(
    val trainerSprite: String? = null,
    val cardStyle: String? = null,
    val language: String? = null,
    val theme: String? = null,
    val soundStyle: String? = null,
    val showLastSeen: Boolean? = null,
)

// The card styles live in the frontend, so only the shape of their identifiers is checked here
private val stylePattern = Regex("[a-z0-9-]{1,32}")

/** The themes there are: those of the shop and the one of the shiny token shop */
private val themes = CosmeticCatalog.THEMES.keys + ShinyCosmetics.IRIDESCENT_THEME

/** The languages the app is translated to. */
val LANGUAGES = setOf("en", "es")

/**
 * How the logged in user's trainer looks, the language, theme and sounds they use the app in, and
 * whether their friends see when they were last connected.
 */
fun Route.trainerRoutes(
    users: UserRepository,
    sessions: SessionRepository,
    inventories: InventoryRepository,
    shinyShop: ShinyShopRepository,
) {
    patch("/api/trainer") {
        val userId = call.requireUserId(sessions) ?: return@patch
        val request = call.receive<TrainerRequest>()
        val error = validate(request)
        if (error != null) {
            call.respond(HttpStatusCode.BadRequest, ErrorResponse(error))
            return@patch
        }
        // What costs something can only be worn once bought in the shop
        val owned = inventories.cosmetics(userId)
        val iridescentCard = request.cardStyle == ShinyCosmetics.IRIDESCENT_CARD
        val iridescentTheme = request.theme == ShinyCosmetics.IRIDESCENT_THEME
        val notUpgraded = (iridescentCard || iridescentTheme) &&
            !shinyShop.owns(userId, ShinyCosmetics.IRIDESCENT_UPGRADE)
        if (notUpgraded) {
            call.respond(HttpStatusCode.Forbidden, ErrorResponse("Buy it in the shiny token shop first"))
            return@patch
        }
        val unpaid = (request.trainerSprite?.let {
            !canWear(ItemKind.TRAINER_SPRITE, CosmeticCatalog.TRAINER_SPRITES, it, owned)
        } ?: false) ||
            (request.cardStyle?.let { !iridescentCard && !Shop.canWear(ItemKind.CARD_STYLE, it, owned) } ?: false) ||
            (request.theme?.let {
                !iridescentTheme && !canWear(ItemKind.THEME, CosmeticCatalog.THEMES, it, owned)
            } ?: false) ||
            (request.soundStyle?.let {
                !canWear(ItemKind.SOUND_STYLE, CosmeticCatalog.SOUND_STYLES, it, owned)
            } ?: false)
        if (unpaid) {
            call.respond(HttpStatusCode.Forbidden, ErrorResponse("Buy it in the shop first"))
            return@patch
        }

        val user = users.updateAppearance(
            userId,
            request.trainerSprite,
            request.cardStyle,
            request.language,
            request.theme,
            request.soundStyle,
            request.showLastSeen,
        )
        call.respond(checkNotNull(user) { "A session outlived its user" }.toResponse())
    }
}

private fun validate(request: TrainerRequest): String? = when {
    listOfNotNull(
        request.trainerSprite,
        request.cardStyle,
        request.language,
        request.theme,
        request.soundStyle,
        request.showLastSeen,
    ).isEmpty() -> "trainerSprite, cardStyle, language, theme, soundStyle or showLastSeen is required"
    request.trainerSprite?.let { it in CosmeticCatalog.TRAINER_SPRITES } == false -> "trainerSprite is not valid"
    request.cardStyle?.let { stylePattern.matches(it) } == false -> "cardStyle is not valid"
    request.language?.let { it in LANGUAGES } == false -> "language must be one of ${LANGUAGES.joinToString()}"
    request.theme?.let { it in themes } == false -> "theme must be one of ${themes.joinToString()}"
    request.soundStyle?.let { it in CosmeticCatalog.SOUND_STYLES } == false ->
        "soundStyle must be one of ${CosmeticCatalog.SOUND_STYLES.keys.joinToString()}"
    else -> null
}

/**
 * Only the characters, themes and sound styles of [catalog] exist, unlike the card styles the frontend
 * may add: one with no price is the free one, never one [Shop.canWear] would take as free for being unknown.
 */
private fun canWear(kind: ItemKind, catalog: Map<String, Long>, id: String, owned: Set<String>): Boolean {
    val price = catalog[id] ?: return false
    return price == 0L || Shop.canWear(kind, id, owned)
}
