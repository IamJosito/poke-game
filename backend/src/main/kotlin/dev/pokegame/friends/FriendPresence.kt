package dev.pokegame.friends

import dev.pokegame.notices.NoticeHub
import io.ktor.server.application.Application
import io.ktor.server.application.log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Tells the friends of a user, through [hub], when they come online or go offline, and [live] and [battles] who left. */
fun Application.tellFriendsOfPresence(
    hub: NoticeHub,
    friends: FriendRepository,
    live: LiveTrades,
    battles: LiveBattles,
) {
    hub.presenceChanged = { userId ->
        if (!hub.isOnline(userId)) {
            live.wentOffline(userId)
            battles.wentOffline(userId)
        }
        launch {
            try {
                hub.friendsChanged(*friends.friendIds(userId).toLongArray())
            } catch (exception: CancellationException) {
                throw exception
            } catch (exception: Exception) {
                // Their friends see it the next time they ask
                log.warn("Could not tell the friends of a user about their presence", exception)
            }
        }
    }
}
