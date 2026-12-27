package dev.pokegame.battle

private const val BOOSTED = 1.2
private const val DOUBLED = 2.0
private const val LUCKY_CRITICALS = 2

/** By their number in the National Pokédex, also those that are not in this one yet */
private const val PIKACHU = 25
private const val FARFETCHD = 83
private const val CUBONE = 104
private const val MAROWAK = 105
private const val CHANSEY = 113
private const val DITTO = 132
private const val CLAMPERL = 366
private const val LATIAS = 380
private const val LATIOS = 381
private const val DIALGA = 483
private const val PALKIA = 484
private const val GIRATINA = 487
private const val GENESECT = 649
private const val SIRFETCHD = 865
private const val OGERPON = 1017

private fun strengthens(holders: Set<Int>, vararg types: String) =
    ItemRules(holders = holders, power = { _, move -> if (move.type in types) BOOSTED else 1.0 })

/**
 * The items that only do something for some species. The large orbs of Dialga, Palkia and Giratina
 * and the masks of Ogerpon also change its form in the official games, and here every one is in its usual form.
 */
internal val SPECIES_ITEMS: Map<String, ItemRules> = buildMap {
    put("light-ball", ItemRules(holders = setOf(PIKACHU), attack = { DOUBLED }))
    put(
        "thick-club",
        ItemRules(holders = setOf(CUBONE, MAROWAK), attack = { physical -> if (physical) DOUBLED else 1.0 }),
    )
    put("stick", ItemRules(holders = setOf(FARFETCHD, SIRFETCHD), critRate = LUCKY_CRITICALS))
    put("lucky-punch", ItemRules(holders = setOf(CHANSEY), critRate = LUCKY_CRITICALS))
    put(
        "metal-powder",
        ItemRules(
            holders = setOf(DITTO),
            defense = { holder, physical -> if (physical && holder.transformed == null) DOUBLED else 1.0 },
        ),
    )
    put(
        "quick-powder",
        ItemRules(holders = setOf(DITTO), speed = { if (it.transformed == null) DOUBLED else 1.0 }),
    )
    put(
        "deep-sea-tooth",
        ItemRules(holders = setOf(CLAMPERL), attack = { physical -> if (physical) 1.0 else DOUBLED }),
    )
    put(
        "deep-sea-scale",
        ItemRules(holders = setOf(CLAMPERL), defense = { _, physical -> if (physical) 1.0 else DOUBLED }),
    )
    put("soul-dew", strengthens(setOf(LATIAS, LATIOS), "psychic", "dragon"))
    listOf("adamant-orb", "adamant-crystal").forEach { put(it, strengthens(setOf(DIALGA), "steel", "dragon")) }
    listOf("lustrous-orb", "lustrous-globe").forEach { put(it, strengthens(setOf(PALKIA), "water", "dragon")) }
    listOf("griseous-orb", "griseous-core").forEach { put(it, strengthens(setOf(GIRATINA), "ghost", "dragon")) }
    listOf("wellspring-mask", "hearthflame-mask", "cornerstone-mask").forEach {
        put(it, ItemRules(holders = setOf(OGERPON), power = { _, _ -> BOOSTED }))
    }
    // They only give its type to its Techno Blast: see [inHandsOf]
    listOf("douse", "shock", "burn", "chill").forEach { put("$it-drive", ItemRules(holders = setOf(GENESECT))) }
}

/**
 * The items that do nothing until the Pokémon they are for comes to the game, as all they do
 * depends on a form, a move or an ability of it. Any other item of the catalog has its rules.
 */
internal val AWAITING_THEIR_POKEMON: Set<String> = buildSet {
    // The type of Silvally, with its RKS System, and of its Multi-Attack
    (TYPES - "normal").forEach { add("$it-memory") }
    // The crowned forms of Zacian and Zamazenta
    add("rusted-sword")
    add("rusted-shield")
    // Protosynthesis and Quark Drive
    add("booster-energy")
}
