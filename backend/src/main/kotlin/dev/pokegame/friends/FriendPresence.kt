package dev.pokegame.friends

import dev.pokegame.notices.NoticeHub
import io.ktor.server.application.Application
import io.ktor.server.application.log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * Tells the friends of a user, through [hub], when they come online or go offline and when they start
 * doing something else, and [live] and [battles] who left. Going offline is when they were last seen.
 */
fun Application.tellFriendsOfPresence(
    hub: NoticeHub,
    friends: FriendRepository,
    live: LiveTrades,
    battles: LiveBattles,
) {
    suspend fun attempt(what: String, block: suspend () -> Unit) {
        try {
            block()
        } catch (exception: CancellationException) {
            throw exception
        } catch (exception: Exception) {
            log.warn("Could not $what", exception)
        }
    }

    // Without it their friends see it the next time they ask
    suspend fun tellFriends(userId: Long) = attempt("tell the friends of a user about their presence") {
        hub.friendsChanged(*friends.friendIds(userId).toLongArray())
    }

    hub.presenceChanged = { userId ->
        val left = !hub.isOnline(userId)
        if (left) {
            live.wentOffline(userId)
            battles.wentOffline(userId)
        }
        launch {
            // Before telling them: they ask for it at once
            if (left) attempt("save when a user was last seen") { friends.saw(userId) }
            tellFriends(userId)
        }
    }
    hub.activityChanged = { userId -> launch { tellFriends(userId) } }
}
