package dev.pokegame.admin

import io.ktor.client.HttpClient
import io.ktor.client.engine.java.Java
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.prepareGet
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.ContentType
import io.ktor.http.isSuccess
import io.ktor.utils.io.readRemaining
import kotlinx.coroutines.CancellationException
import kotlinx.io.readByteArray

/** The repository the PokeAPI sprites are copied from, and the only place icons are downloaded from. */
const val SPRITES_URL = "https://raw.githubusercontent.com/PokeAPI/sprites/master"

/** The most bytes an icon may have. */
const val MAX_ICON_BYTES = 500 * 1024

private const val GAME_PREFIX = "game:"
private const val SPRITES_PREFIX = "sprites:"

private const val MAX_PATH_LENGTH = 200
private const val TIMEOUT_MILLIS = 15_000L

/** A relative path to an image: no part of it starts with a dot, and there is no scheme or query. */
private val imagePath = Regex("""([A-Za-z0-9_-][A-Za-z0-9_.-]*/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(png|gif|svg)""")

private fun isImagePath(path: String) = path.length <= MAX_PATH_LENGTH && ".." !in path && imagePath.matches(path)

/** The path in the sprites repository of a `sprites:` icon, or null for any other. */
fun spritePath(icon: String): String? =
    if (icon.startsWith(SPRITES_PREFIX)) icon.removePrefix(SPRITES_PREFIX) else null

/** The asset of a `game:` icon, or null for any other. */
fun assetPath(icon: String): String? = if (icon.startsWith(GAME_PREFIX)) icon.removePrefix(GAME_PREFIX) else null

/** Whether [icon] is an asset of the game or a sprite of the repository. */
fun isValidIcon(icon: String): Boolean {
    val sprite = spritePath(icon)
    if (sprite != null) return isImagePath(sprite)
    val asset = assetPath(icon) ?: return false
    return isImagePath(asset.removePrefix("/"))
}

/** The content type of an image path, taken from its extension. */
fun iconContentType(path: String): ContentType = when (path.substringAfterLast('.')) {
    "gif" -> ContentType.Image.GIF
    "svg" -> ContentType.Image.SVG
    else -> ContentType.Image.PNG
}

class IconUnavailableException(message: String, cause: Throwable? = null) : Exception(message, cause)

fun interface IconDownloader {
    /**
     * The bytes of the sprite at [path], at most one more than [MAX_ICON_BYTES] so the caller can
     * tell it is too big. Throws [IconUnavailableException] when it cannot be had.
     */
    suspend fun download(path: String): ByteArray
}

private fun iconHttpClient(): HttpClient = HttpClient(Java) {
    // A redirect could lead anywhere
    followRedirects = false
    install(HttpTimeout) {
        requestTimeoutMillis = TIMEOUT_MILLIS
        connectTimeoutMillis = TIMEOUT_MILLIS
    }
}

/** Downloads from the PokeAPI sprites repository. The client is only created when first needed. */
class GithubIconDownloader(private val baseUrl: String = SPRITES_URL) : IconDownloader {
    private val client by lazy(::iconHttpClient)

    override suspend fun download(path: String): ByteArray = try {
        client.prepareGet("$baseUrl/$path").execute { response ->
            if (!response.status.isSuccess()) {
                throw IconUnavailableException("The sprites repository answered ${response.status}")
            }
            response.bodyAsChannel().readRemaining(MAX_ICON_BYTES + 1L).readByteArray()
        }
    } catch (cancellation: CancellationException) {
        throw cancellation
    } catch (unavailable: IconUnavailableException) {
        throw unavailable
    } catch (failure: Exception) {
        throw IconUnavailableException("The sprites repository could not be reached: $failure", failure)
    }
}
