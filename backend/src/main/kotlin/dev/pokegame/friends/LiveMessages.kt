package dev.pokegame.friends

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.ClassDiscriminatorMode
import kotlinx.serialization.json.Json

/**
 * What a browser says in a live connection, one JSON object per message with its `type`. The first
 * one is always [Authenticate] and the second one [Join]; the rest belong to what the room plays.
 */
@Serializable
sealed interface LiveCommand {
    /** Not a data class, so the token never ends in a log by printing the message. */
    @Serializable
    @SerialName("auth")
    class Authenticate(val token: String) : LiveCommand

    /** [client] is a name the tab chose for itself: the same one takes its place back after a cut. */
    @Serializable
    @SerialName("join")
    data class Join(val room: String, val client: String) : LiveCommand

    @Serializable
    @SerialName("offer")
    data class Offer(val copyId: Long) : LiveCommand

    /** [revision] is the one of the offers on screen, so nobody confirms something they have not seen. */
    @Serializable
    @SerialName("confirm")
    data class Confirm(val revision: Int) : LiveCommand

    @Serializable
    @SerialName("cancel")
    data object Cancel : LiveCommand
}

/** A copy on the table. [copyId] is only told to its owner. */
@Serializable
data class LiveOfferResponse(
    val copyId: Long?,
    val pokemonId: Int,
    val shiny: Boolean,
    val level: Int,
    val ability: String,
    /** Whether it evolves on being traded */
    val evolves: Boolean,
)

/** One side of a trade. [pokemon] is null until they choose one. */
@Serializable
data class LiveSideResponse(val pokemon: LiveOfferResponse?, val confirmed: Boolean, val connected: Boolean)

/** What the server says in a live connection, with its `type` too. */
@Serializable
sealed interface LiveEvent {
    /** Said now and then, so the browser notices a connection that is dead but was never closed. */
    @Serializable
    @SerialName("ping")
    data object Ping : LiveEvent

    /** Everything a trade has on screen: sent whole on joining and with each change. */
    @Serializable
    @SerialName("trade")
    data class Trade(
        val room: String,
        val revision: Int,
        val friend: FriendResponse,
        val mine: LiveSideResponse,
        val theirs: LiveSideResponse,
    ) : LiveEvent

    /** The trade is done: the species that left and the copy that arrived. */
    @Serializable
    @SerialName("traded")
    data class Traded(
        val friend: FriendResponse,
        val sent: OfferedPokemonResponse,
        val received: ReceivedResponse,
    ) : LiveEvent

    /** The room is closed and nothing changed. */
    @Serializable
    @SerialName("cancelled")
    data object Cancelled : LiveEvent

    /**
     * The last message was not possible. After [LiveError.NO_ROOM] and
     * [LiveError.ALREADY_OPEN] the server closes the connection.
     */
    @Serializable
    @SerialName("error")
    data class Failed(val code: LiveError) : LiveEvent
}

enum class LiveError {
    /** Not a message, or not one for now */
    INVALID,

    /** The room does not exist, is over or belongs to others */
    NO_ROOM,

    /** The user is in the room from another tab or device */
    ALREADY_OPEN,
    COPY_NOT_AVAILABLE,

    /** The offers changed just before confirming them */
    OFFER_CHANGED,

    /** Someone has not chosen a Pokémon */
    NOTHING_OFFERED,
    FAILED,
}

@OptIn(ExperimentalSerializationApi::class)
private val liveJson = Json { classDiscriminatorMode = ClassDiscriminatorMode.POLYMORPHIC }

internal fun LiveEvent.toText(): String = liveJson.encodeToString(LiveEvent.serializer(), this)

/** Null when it is not a message a browser can send. */
internal fun liveCommandOf(text: String): LiveCommand? = try {
    liveJson.decodeFromString(LiveCommand.serializer(), text)
} catch (_: SerializationException) {
    null
} catch (_: IllegalArgumentException) {
    null
}
