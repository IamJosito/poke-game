package dev.pokegame.battle

import kotlinx.serialization.json.Json

/**
 * What PokeAPI does not say about the moves and the abilities need, taken from Pokémon Showdown:
 * `contact`, `punch`, `sound`, `powder`, `secondary` (it has an additional effect), `recoil`
 * (it hurts its user), `heal` (it recovers HP, also by taking it), `ohko`, `defrost` (it thaws its
 * user), `thaws` (it thaws its target),
 * `bypasssub` (it goes past a Substitute), `reflectable` (Magic Coat gives it back), `snatch`
 * (Snatch steals it), `wind` (it feeds a Wind Rider) and `slicing` (Sharpness makes it stronger).
 */
internal object MoveFlags {
    private val flags: Map<String, Set<String>> =
        checkNotNull(MoveFlags::class.java.getResourceAsStream("/pokedex/move-flags.json")) {
            "move-flags.json is missing"
        }.use { Json.decodeFromString(it.readBytes().decodeToString()) }

    fun has(move: String, flag: String): Boolean = flag in flags[move].orEmpty()

    /** Struggle is not in the Pokédex and touches its target */
    fun makesContact(move: String): Boolean = move == BattleConfig.STRUGGLE || has(move, "contact")
}
