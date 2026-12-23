package dev.pokegame.friends

import dev.pokegame.captures.PokemonCopy
import dev.pokegame.captures.toResponse
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import org.slf4j.LoggerFactory
import kotlin.time.Duration

/**
 * A trade between two friends who are both there: each one puts a copy on the table and, once both
 * confirm the same two, they are swapped. [cancelled] is told who has to know that it was called
 * off, and [finished] that both are free again.
 */
class TradeRoom(
    id: String,
    private val people: Map<Long, FriendResponse>,
    private val offers: OfferRepository,
    scope: CoroutineScope,
    back: Duration,
    private val cancelled: (userId: Long) -> Unit,
    private val finished: () -> Unit,
) : LiveRoom(id, people.keys, scope, back) {
    private val table = mutableMapOf<Long, PokemonCopy>()
    private val confirmed = mutableSetOf<Long>()

    /** Grows each time the offers change, which takes the confirmations away */
    private var revision = 0

    private fun other(userId: Long): Long = players.first { it != userId }

    override suspend fun joined(userId: Long) {
        // Both may have confirmed while one of them was away
        if (!trade()) tellAll()
    }

    override suspend fun left(userId: Long) = tellAll()

    override suspend fun received(userId: Long, command: LiveCommand) {
        when (command) {
            is LiveCommand.Offer -> offer(userId, command.copyId)
            is LiveCommand.Confirm -> confirm(userId, command.revision)
            LiveCommand.Cancel -> abandoned(userId)
            is LiveCommand.Authenticate, is LiveCommand.Join -> tell(userId, LiveEvent.Failed(LiveError.INVALID))
        }
    }

    override suspend fun abandoned(userId: Long?) {
        end(players.associateWith { LiveEvent.Cancelled }, left = userId)
        (players - setOfNotNull(userId)).forEach(cancelled)
    }

    override fun ended() = finished()

    private suspend fun offer(userId: Long, copyId: Long) {
        val copy = offers.sendable(userId, copyId)
        if (copy == null) {
            tell(userId, LiveEvent.Failed(LiveError.COPY_NOT_AVAILABLE))
            // The one on the table may be the one that cannot be sent any more
            if (table[userId]?.id == copyId) {
                table.remove(userId)
                changed()
            }
            return tellAll()
        }
        if (table[userId]?.id == copyId) return
        table[userId] = copy
        changed()
        tellAll()
    }

    private suspend fun confirm(userId: Long, seen: Int) {
        when {
            seen != revision -> tell(userId, LiveEvent.Failed(LiveError.OFFER_CHANGED))
            table.size < players.size -> tell(userId, LiveEvent.Failed(LiveError.NOTHING_OFFERED))
            else -> {
                confirmed += userId
                if (trade()) return
            }
        }
        tellAll()
    }

    private fun changed() {
        revision++
        confirmed.clear()
    }

    /** Swaps the two copies once both have confirmed and are there to see it. True when it is over. */
    private suspend fun trade(): Boolean {
        if (!confirmed.containsAll(players) || !everyoneConnected) return false
        val (one, two) = players.toList()
        val result = try {
            offers.swap(one, table.getValue(one).id, two, table.getValue(two).id)
        } catch (exception: CancellationException) {
            throw exception
        } catch (exception: Exception) {
            log.error("A live trade failed", exception)
            changed()
            players.forEach { tell(it, LiveEvent.Failed(LiveError.FAILED)) }
            return false
        }
        when (result) {
            is SwapResult.Swapped -> {
                end(
                    result.received.mapValues { (userId, received) ->
                        val sent = table.getValue(userId)
                        LiveEvent.Traded(
                            people.getValue(other(userId)),
                            OfferedPokemonResponse(sent.pokemonId, sent.shiny, sent.level),
                            ReceivedResponse(received.copy.toResponse(), received.evolvedFrom),
                        )
                    },
                )
                return true
            }

            SwapResult.NotFriends -> {
                abandoned(null)
                return true
            }

            is SwapResult.CopyNotAvailable -> {
                table -= result.owners
                changed()
                players.forEach { tell(it, LiveEvent.Failed(LiveError.COPY_NOT_AVAILABLE)) }
                return false
            }
        }
    }

    private fun tellAll() = players.forEach { userId ->
        val otherId = other(userId)
        tell(
            userId,
            LiveEvent.Trade(id, revision, people.getValue(otherId), side(userId, own = true), side(otherId, own = false)),
        )
    }

    private fun side(userId: Long, own: Boolean) = LiveSideResponse(
        table[userId]?.let {
            LiveOfferResponse(
                it.id.takeIf { own },
                it.pokemonId,
                it.shiny,
                it.level,
                it.ability,
                tradeEvolutionOf(it.pokemonId) != null,
            )
        },
        userId in confirmed,
        isConnected(userId),
    )

    private companion object {
        val log = LoggerFactory.getLogger(TradeRoom::class.java)
    }
}
