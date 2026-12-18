import { Music, Track } from './track';
import { arcade } from './tracks/arcade';
import { farm } from './tracks/farm';
import { idle } from './tracks/idle';
import { lights } from './tracks/lights';
import { menu } from './tracks/menu';
import { mine } from './tracks/mine';
import { pokedex } from './tracks/pokedex';
import { shop } from './tracks/shop';
import { ballThrow } from './tracks/throw';
import { training } from './tracks/training';
import { whack } from './tracks/whack';
import { workshop } from './tracks/workshop';

/** Every tune of the app. Loaded when the first one is about to sound */
export const TRACKS: Record<Music, Track> = {
  menu: new Track(menu),
  pokedex: new Track(pokedex),
  shop: new Track(shop),
  workshop: new Track(workshop),
  arcade: new Track(arcade),
  throw: new Track(ballThrow),
  lights: new Track(lights),
  whack: new Track(whack),
  idle: new Track(idle),
  farm: new Track(farm),
  mine: new Track(mine),
  training: new Track(training),
};
