import { vi } from 'vitest';
import { Friend } from '../models/friend.model';
import {
  LiveCommand,
  LiveEvent,
  LiveOffer,
  LiveSide,
  LiveSituation,
  LiveTable,
} from '../models/live-trade.model';
import { LiveConnectionService, LiveListener } from '../services/live-connection.service';
import { BROCK } from './friends';

/** What there is about the trades in person; pass only what a test cares about */
export function situationOf(parts: Partial<LiveSituation> = {}): LiveSituation {
  return { invitation: null, room: null, cancelled: [], battle: null, answers: [], ...parts };
}

export function invitationFrom(from: Friend = BROCK, id = 'invitation') {
  return { id, from, remainingMs: 48_000, totalMs: 60_000 };
}

export const PIKACHU_OFFER: LiveOffer = {
  copyId: 1,
  pokemonId: 25,
  shiny: false,
  level: 34,
  ability: 'static',
  evolves: false,
};
export const HAUNTER_OFFER: LiveOffer = {
  copyId: null,
  pokemonId: 93,
  shiny: true,
  level: 31,
  ability: 'levitate',
  evolves: true,
};

const EMPTY: LiveSide = { pokemon: null, confirmed: false, connected: true };

/** A room with Brock */
export function tableOf(
  mine: Partial<LiveSide> = {},
  theirs: Partial<LiveSide> = {},
  revision = 2,
): LiveTable {
  return {
    room: 'room',
    revision,
    friend: BROCK,
    mine: { ...EMPTY, ...mine },
    theirs: { ...EMPTY, ...theirs },
  };
}

/** Stands for the live connection: what was said, and a way to answer */
export function fakeLiveConnection() {
  const rooms: string[] = [];
  const said: LiveCommand[] = [];
  let listener: LiveListener | null = null;
  const close = vi.fn();
  return {
    rooms,
    said,
    close,
    /** The server says something */
    tell: (event: LiveEvent) => {
      listener!.connected(true);
      listener!.event(event);
    },
    cut: () => listener!.connected(false),
    lose: () => listener!.lost(),
    provider: {
      provide: LiveConnectionService,
      useValue: {
        enter: (room: string, listens: LiveListener) => {
          rooms.push(room);
          listener = listens;
          return { send: (command: LiveCommand) => said.push(command), close };
        },
      },
    },
  };
}
