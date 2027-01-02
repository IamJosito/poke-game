/** Background tunes, each one a recording of every sound pack that loops while its screen is open */
export type Music =
  | 'menu'
  | 'pokedex'
  | 'shop'
  | 'shiny'
  | 'workshop'
  | 'arcade'
  | 'throw'
  | 'lights'
  | 'whack'
  | 'idle'
  | 'farm'
  | 'mine'
  | 'training'
  | 'wild'
  | 'trainer'
  | 'leader'
  | 'friend'
  | 'evolution';

/** How heated the game is: a tune with softer recordings goes up with it */
export type Intensity = 0 | 1 | 2;
