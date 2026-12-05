package dev.pokegame.keepalive

import io.ktor.server.application.Application
import io.ktor.server.application.log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.runInterruptible
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration

/** Render's free plan puts a service to sleep after 15 minutes without incoming requests. */
val KEEP_ALIVE_INTERVAL = 10.minutes

private val REQUEST_TIMEOUT = 1.minutes.toJavaDuration()

private val client by lazy { HttpClient.newBuilder().connectTimeout(REQUEST_TIMEOUT).build() }

/** The status code of a GET to [url]. */
suspend fun httpStatus(url: URI): Int = runInterruptible(Dispatchers.IO) {
    val request = HttpRequest.newBuilder(url).timeout(REQUEST_TIMEOUT).build()
    client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode()
}

/**
 * Requests this service's own public URL every [interval] until the application stops, so that
 * Render does not put it to sleep. It leaves the database alone: Neon wakes up when it is needed.
 */
fun Application.keepAlive(
    publicUrl: String,
    interval: Duration = KEEP_ALIVE_INTERVAL,
    ping: suspend (URI) -> Int = ::httpStatus,
): Job {
    val target = URI.create(publicUrl.trimEnd('/') + "/health")
    return launch {
        log.info("Keeping the service awake: requesting {} every {}", target, interval)
        while (isActive) {
            delay(interval)
            try {
                val status = ping(target)
                if (status != 200) log.warn("Keep-alive request to {} answered {}", target, status)
            } catch (cancellation: CancellationException) {
                throw cancellation
            } catch (failure: Exception) {
                // A failed request must not end the task: the next one may work
                log.warn("Keep-alive request to {} failed: {}", target, failure.toString())
            }
        }
    }
}
