package dev.pokegame.battle

/** The types each type hits for double, half and nothing */
private class Matchups(val double: String = "", val half: String = "", val none: String = "")

private val CHART = mapOf(
    "normal" to Matchups(half = "rock steel", none = "ghost"),
    "fire" to Matchups("grass ice bug steel", "fire water rock dragon"),
    "water" to Matchups("fire ground rock", "water grass dragon"),
    "electric" to Matchups("water flying", "electric grass dragon", "ground"),
    "grass" to Matchups("water ground rock", "fire grass poison flying bug dragon steel"),
    "ice" to Matchups("grass ground flying dragon", "fire water ice steel"),
    "fighting" to Matchups("normal ice rock dark steel", "poison flying psychic bug fairy", "ghost"),
    "poison" to Matchups("grass fairy", "poison ground rock ghost", "steel"),
    "ground" to Matchups("fire electric poison rock steel", "grass bug", "flying"),
    "flying" to Matchups("grass fighting bug", "electric rock steel"),
    "psychic" to Matchups("fighting poison", "psychic steel", "dark"),
    "bug" to Matchups("grass psychic dark", "fire fighting poison flying ghost steel fairy"),
    "rock" to Matchups("fire ice flying bug", "fighting ground steel"),
    "ghost" to Matchups("psychic ghost", "dark", "normal"),
    "dragon" to Matchups("dragon", "steel", "fairy"),
    "dark" to Matchups("psychic ghost", "fighting dark fairy"),
    "steel" to Matchups("ice rock fairy", "fire water electric steel"),
    "fairy" to Matchups("fighting dragon dark", "fire poison steel"),
)

private fun String.has(type: String) = type in split(' ')

internal val TYPES: Set<String> = CHART.keys

/** How much an attack of [type] is multiplied against a Pokémon of [defending] */
fun effectiveness(type: String, defending: List<String>): Double {
    val matchups = CHART[type] ?: return 1.0
    return defending.fold(1.0) { total, other ->
        total * when {
            matchups.none.has(other) -> 0.0
            matchups.double.has(other) -> 2.0
            matchups.half.has(other) -> 0.5
            else -> 1.0
        }
    }
}
