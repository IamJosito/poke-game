import { SavedMember, SavedTeam, SavedTeams } from '../models/saved-team.model';

export function memberOf(changes: Partial<SavedMember> = {}): SavedMember {
  return { copyId: 1, pokemonId: 1, shiny: false, nickname: null, state: 'available', ...changes };
}

export function savedTeamOf(changes: Partial<SavedTeam> = {}): SavedTeam {
  return { slot: 0, name: 'Main', inUse: false, members: [memberOf()], ...changes };
}

/** Three teams of five slots: the one in use, one to use and one with two missing */
export function savedTeams(): SavedTeams {
  return {
    slots: 5,
    teams: [
      savedTeamOf({ inUse: true }),
      savedTeamOf({
        slot: 1,
        name: 'League',
        members: [memberOf({ copyId: 2, pokemonId: 2 }), memberOf({ copyId: 3, shiny: true })],
      }),
      savedTeamOf({
        slot: 2,
        name: 'Catchers',
        members: [
          memberOf({ copyId: 4 }),
          memberOf({ copyId: 5, nickname: 'Snorlax', state: 'working' }),
          memberOf({ copyId: 6, pokemonId: 2, state: 'gone' }),
        ],
      }),
    ],
  };
}
