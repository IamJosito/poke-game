package dev.pokegame.battle

import dev.pokegame.captures.NewPokemon
import dev.pokegame.captures.WildMeeting
import dev.pokegame.captures.WildPlace
import dev.pokegame.captures.newPokemon
import dev.pokegame.captures.pick
import dev.pokegame.captures.randomGender
import dev.pokegame.challenge.WeeklyChallenge
import dev.pokegame.gyms.GymDifficulty
import dev.pokegame.gyms.GymLeader
import dev.pokegame.gyms.Gyms
import dev.pokegame.gyms.LEAGUE_BATTLES
import dev.pokegame.gyms.LeaderPokemon
import dev.pokegame.gyms.LeagueRival
import dev.pokegame.pokedex.MAX_LEVEL
import dev.pokegame.pokedex.MIN_WILD_LEVEL
import dev.pokegame.pokedex.Pokedex
import dev.pokegame.tournament.ROUNDS
import dev.pokegame.tournament.TournamentRun
import dev.pokegame.wallet.Rarity
import dev.pokegame.wallet.rarityOf
import kotlin.random.Random

/** Levels of reputation that add one level to a story rival */
private const val REPUTATION_PER_LEVEL = 20

/** Story battles won in a row that add one level to a story rival */
private const val STREAK_PER_LEVEL = 5

/** How far the level of a wild Pokémon may be from the average of the team */
private const val WILD_SPREAD = 2

/** Levels of reputation, and battles of the streak, that count as one point of strength */
private const val REPUTATION_PER_POINT = 10

/** Who is fought and by which rules */
data class Rival(val team: List<NewPokemon>, val rules: BattleRules)

/** What a story trainer of a difficulty is like: the most Pokémon they bring and what they are */
private data class StoryTier(val difficulty: Difficulty, val trainer: TrainerCategory, val size: Int)

private val STORY_TIERS = listOf(
    StoryTier(Difficulty.EASY, TrainerCategory.YOUNGSTER, 2),
    StoryTier(Difficulty.NORMAL, TrainerCategory.BUG_CATCHER, 3),
    StoryTier(Difficulty.HARD, TrainerCategory.HIKER, 4),
    StoryTier(Difficulty.VERY_HARD, TrainerCategory.VETERAN, BattleConfig.TEAM_SIZE),
)

/** Strength needed to reach each story tier after the first one, and each arcade difficulty */
private val STORY_STEPS = listOf(10, 20, 35)
private val ARCADE_STEPS = listOf(15, 30, 50)

/** The average level of the team, rounded */
fun averageLevel(team: List<NewPokemon>): Int = (team.sumOf { it.level } + team.size / 2) / team.size

/**
 * How hard a story rival is: the average level of the team plus the reputation (a point for each
 * 10 levels) and the streak. Bosses are for the leaders, so the story stops at very hard.
 */
fun storyDifficulty(average: Int, reputationLevel: Int, streak: Int): Difficulty =
    storyTier(average, reputationLevel, streak).difficulty

private fun storyTier(average: Int, reputationLevel: Int, streak: Int): StoryTier {
    val strength = average + reputationLevel / REPUTATION_PER_POINT + streak
    return STORY_TIERS[STORY_STEPS.count { strength >= it }]
}

/** How hard a wild Pokémon of the arcade is: only the average level of the team counts */
fun arcadeDifficulty(average: Int): Difficulty = STORY_TIERS[ARCADE_STEPS.count { average >= it }].difficulty

/**
 * The rival of a battle: a trainer in the story, whose number of Pokémon, level, category and
 * money depend on the team, the reputation and the streak; one wild Pokémon in the arcade, which
 * only depends on the team. What they hold depends on the difficulty. A wild Pokémon to catch is met,
 * so it is [wildRival] that makes it.
 */
fun rivalFor(mode: BattleMode, team: List<NewPokemon>, reputationLevel: Int, streak: Int, random: Random): Rival {
    val average = averageLevel(team)
    return when (mode) {
        BattleMode.STORY -> {
            val tier = storyTier(average, reputationLevel, streak)
            val level = average + reputationLevel / REPUTATION_PER_LEVEL + streak / STREAK_PER_LEVEL
            val rivals = List(minOf(team.size, tier.size)) { randomRival(level, random) }
            Rival(
                equipped(rivals, tier.difficulty, wild = false, random),
                BattleRules(OpponentKind.TRAINER, tier.difficulty, tier.trainer),
            )
        }

        BattleMode.ARCADE -> {
            val difficulty = arcadeDifficulty(average)
            val wild = listOf(randomRival(wildLevel(average, random), random))
            Rival(
                equipped(wild, difficulty, wild = true, random),
                BattleRules(OpponentKind.WILD, difficulty, canFlee = true),
            )
        }

        BattleMode.WILD -> error("It is met, not made up")
        BattleMode.GYM, BattleMode.LEAGUE, BattleMode.TOURNAMENT, BattleMode.WEEKLY -> error("They have their own team")
    }
}

private fun wildLevel(average: Int, random: Random) =
    (average + random.nextInt(-WILD_SPREAD, WILD_SPREAD + 1)).coerceIn(MIN_WILD_LEVEL, MAX_LEVEL)

/**
 * A wild Pokémon that can be caught, as the captures [meet] one of a level: around that of the team
 * and as hard as in the arcade, with what it holds.
 */
fun wildRival(team: List<NewPokemon>, random: Random, meet: (level: Int) -> WildMeeting): Rival {
    val average = averageLevel(team)
    val met = meet(wildLevel(average, random))
    return Rival(
        listOf(met.pokemon.copy(heldItem = met.heldItem)),
        BattleRules(OpponentKind.WILD, arcadeDifficulty(average), canFlee = true, catching = CatchRules(met.ranked)),
    )
}

private fun BattleZone.level(random: Random) = random.nextInt(minLevel, maxLevel + 1)

/**
 * A trainer of the [zone], of any of its classes and as hard as it says: neither the level of the [team], the
 * reputation nor the streak count, but for the [moneyBonus] of the last one.
 */
fun zoneTrainer(zone: BattleZone, team: List<NewPokemon>, moneyBonus: Int, random: Random): Rival {
    val trainer = TrainerCategory.valueOf(zone.trainers.random(random))
    val place = WildPlace(zone.types)
    val rivals = List(minOf(team.size, zone.maxPokemon)) { randomRival(zone.level(random), random, place) }
    return Rival(
        equipped(rivals, zone.difficulty, wild = false, random),
        BattleRules(OpponentKind.TRAINER, zone.difficulty, trainer, zone = zone.id, moneyBonus = moneyBonus),
    )
}

/** The lowest level a Pokémon of that species comes out at in the zone, if the whistle calls it */
fun BattleZone.lowestLevelOf(species: Int): Int = maxOf(minLevel, Pokedex.minLevel(species))

/** Whether the species can come out in the zone, whose levels it has to reach, knowing some move */
fun BattleZone.canHold(species: Int): Boolean =
    Pokedex.has(species) && lowestLevelOf(species) <= maxLevel &&
        Pokedex.movesAt(species, lowestLevelOf(species)).isNotEmpty()

/**
 * A wild Pokémon of the [zone] that can be caught, as the captures [meet] one of a level in a place. With a
 * [species], which the zone [canHold], the level is one it reaches.
 */
fun zoneWild(
    zone: BattleZone,
    legendaries: Boolean,
    random: Random,
    species: Int? = null,
    meet: (level: Int, place: WildPlace) -> WildMeeting,
): Rival {
    val level = if (species == null) zone.level(random) else random.nextInt(zone.lowestLevelOf(species), zone.maxLevel + 1)
    val met = meet(level, WildPlace(zone.types, legendaries, zone.id))
    return Rival(
        listOf(met.pokemon.copy(heldItem = met.heldItem)),
        BattleRules(
            OpponentKind.WILD,
            zone.difficulty,
            canFlee = true,
            catching = CatchRules(met.ranked),
            zone = zone.id,
        ),
    )
}

/** A gym [leader] with their own team, always the same but for whether each one is male or female */
fun leaderRival(leader: GymLeader, random: Random, difficulty: GymDifficulty = GymDifficulty.NORMAL): Rival = Rival(
    ownTeam(leader.team, random),
    BattleRules(
        OpponentKind.LEADER,
        Difficulty.BOSS,
        TrainerCategory.GYM_LEADER,
        leader = leader.id,
        gymDifficulty = difficulty,
    ),
)

/** The leader of the weekly challenge, who plays as in their gym with the team drawn for that week */
fun challengeRival(challenge: WeeklyChallenge): Rival = Rival(
    challenge.team,
    BattleRules(
        OpponentKind.LEADER,
        Difficulty.BOSS,
        TrainerCategory.GYM_LEADER,
        leader = challenge.leader.id,
        weekly = challenge.week,
    ),
)

/** The same with the [rival] of the battle [number] of the league */
fun leagueRival(
    rival: LeagueRival,
    number: Int,
    random: Random,
    difficulty: GymDifficulty = GymDifficulty.NORMAL,
): Rival {
    val trainer = if (number == LEAGUE_BATTLES) TrainerCategory.CHAMPION else TrainerCategory.ELITE_FOUR
    return Rival(
        ownTeam(rival.team, random),
        BattleRules(
            OpponentKind.LEADER,
            Difficulty.BOSS,
            trainer,
            league = LeagueMatch(rival.key, number),
            gymDifficulty = difficulty,
        ),
    )
}

/** Who the player fights now in the tournament, with the Pokémon they were lent. The one of the final plays as a leader. */
fun tournamentRival(run: TournamentRun): Rival {
    val rival = run.entrants[run.rival]
    val difficulty = if (run.round == ROUNDS) Difficulty.BOSS else Difficulty.VERY_HARD
    return Rival(
        rival.team,
        BattleRules(
            OpponentKind.TRAINER,
            difficulty,
            rival.category,
            givesExperience = false,
            tournament = TournamentMatch(run.round, run.rival, checkNotNull(rival.name), rival.woman),
        ),
    )
}

private fun ownTeam(team: List<LeaderPokemon>, random: Random): List<NewPokemon> =
    team.map {
        val species = Gyms.speciesOf(it).id
        NewPokemon(
            species,
            false,
            it.level,
            it.nature,
            it.ability,
            randomGender(species, random),
            it.moves,
            heldItem = it.heldItem,
        )
    }

/** Any species that can be that level and has something to attack with, legendary ones apart */
private fun randomRival(wanted: Int, random: Random, place: WildPlace = WildPlace()): NewPokemon {
    val level = wanted.coerceIn(MIN_WILD_LEVEL, MAX_LEVEL)
    val species = Pokedex.species.filter {
        rarityOf(it.id) != Rarity.LEGENDARY && Pokedex.minLevel(it.id) <= level &&
            Pokedex.movesAt(it.id, level).isNotEmpty()
    }.pick(random, place::weight)
    return newPokemon(species.id, false, level, random)
}
