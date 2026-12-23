/** The colours of the design. Its palettes keep their names, which the animations use as they came */

/** Five colours of each material, from the edge to the middle */
const MATERIALS = {
  agua: '14408f 1f74d8 46a6f2 9adcff f0fbff',
  hielo: '2f6fb0 5fb4e6 9fe0f7 d6f6ff ffffff',
  planta: '1f5a2a 2f8f3a 5fc24a a9e86a f0ffd0',
  veneno: '4a1a6a 7a2f9a a552c8 d08aea f7e0ff',
  lodo: '3a2212 5e3c22 845834 ac7c4e cfa878',
  acido: '3f5a12 6f9a1c a6cf2c d8f05a fbffd0',
  sombra: '120a22 2c1748 54307c 8a58b8 d9b8f2',
  psi: '8a1f5f d0368a f56cb0 ffaed6 fff0f8',
  elec: 'b8720a f0a818 ffd93a fff27a ffffff',
  dragon: '2a1f8a 4a3fd8 6f7af5 7fd8ff f0fbff',
  metal: '4a5268 7b869e aab4c8 dbe2ee ffffff',
  hada: 'b8487f ef7fb4 ffa9cf ffd6e8 ffffff',
  luz: '8a7a5c c9b78c ece0bd fff6dd ffffff',
  viento: '6a93b8 a2c6de cfe6f2 eef8fd ffffff',
  lucha: '8f2a1a d8552a f58a3c ffc478 fff2dc',
  roca: '2e2a30 5c5660 857d84 aaa2a4 cfc8c4',
  oscuro: '0c0a18 221c38 3c3358 5f5480 9a8fc0',
  bicho: '4a5a0e 7f9a1a b4cf30 e0ef6a fbffd8',
  arena: '7a5c30 a8844a c8a868 dfc890 f2e4bc',
  oro: '9a5a08 d8920e f6c532 ffe57a fffbe0',
  cura: '1f7a4a 34b36a 6fe08a b8f7b0 f4fff0',
  rojo: '6a0f22 b01f34 e8404a ff8f8a ffe6e0',
  aural: '1f4fb8 2f8ff0 5cc8ff b0ecff ffffff',
  rosa: 'a02f8a d84fc0 f58ae0 ffc4f2 ffffff',
};

export type Material = keyof typeof MATERIALS;
/** What a flame is made of: a material, or the plain (`n`), ghostly (`v`), white (`w`) or blue (`b`) fire */
export type Fuel = Material | 'n' | 'v' | 'w' | 'b';
/** What a spark or a ring is made of */
export type Glint = Material | keyof typeof GLINTS;
/** Any of the names above */
export type Paint = Fuel | Glint;
type Layers = [colour: string, size: number][];

export const P5 = Object.fromEntries(
  Object.entries(MATERIALS).map(([name, colours]) => [
    name,
    colours.split(' ').map((colour) => `#${colour}`),
  ]),
) as Record<Material, string[]>;

const SIZES = [1.14, 1, 0.74, 0.44, 0.2];

/** The colour and size of each layer of a flame */
export const FUELS = {
  ...(Object.fromEntries(
    Object.entries(P5).map(([name, colours]) => [
      name,
      colours.map((colour, layer) => [colour, SIZES[layer]]),
    ]),
  ) as Record<Material, Layers>),
  n: [
    ['#a81f3a', 1.14],
    ['#ee4a24', 1],
    ['#ff8f1f', 0.76],
    ['#ffd447', 0.5],
    ['#fffce0', 0.27],
  ],
  v: [
    ['#3a1a7a', 1.16],
    ['#6a2fd0', 1],
    ['#9a5bff', 0.74],
    ['#c9a6ff', 0.48],
    ['#f4ecff', 0.27],
  ],
  w: [
    ['#ee4a24', 1.14],
    ['#ff8f1f', 1.02],
    ['#ffd447', 0.84],
    ['#fffce0', 0.58],
    ['#ffffff', 0.34],
  ],
  b: [
    ['#ee4a24', 1.14],
    ['#ff8f1f', 1],
    ['#5ec8ff', 0.74],
    ['#c8f0ff', 0.52],
    ['#ffffff', 0.32],
  ],
} as Record<Fuel, Layers>;

/** The flames that end in a point */
export const POINTED = new Set<string>(['n', 'v', 'w', 'b', 'sombra', 'dragon', 'aural', 'rosa']);

/** The colours of a big spark and a small one */
export const GLINTS = {
  f: ['#ffe26a', '#ff8a2a'],
  e: ['#fffbd0', '#ffd93a'],
  w: ['#ffffff', '#ffe9a8'],
  g: ['#e6fff6', '#4fe3c1'],
  p: ['#ffd9ff', '#d865ff'],
  v: ['#f4ecff', '#9a5bff'],
  b: ['#ffffff', '#5ec8ff'],
  k: ['#7a7f96', '#565a70'],
  r: ['#ff8f1f', '#ee4a24'],
};

export const isMaterial = (name: string): name is Material => name in P5;

export const BOLT: Layers = [
  ['#7a3cff', 2.5],
  ['#ffc21a', 1.7],
  ['#fff27a', 1.15],
  ['#ffffff', 0.6],
];
export const BAND: Layers = [
  ['#a81f3a', 1.9],
  ['#ee4a24', 1.45],
  ['#ff8f1f', 1],
  ['#ffd447', 0.5],
];

/** The light each paint throws, as `r,g,b` */
export const LIGHTS: Record<string, string> = {
  v: '150,95,255',
  b: '94,200,255',
  w: '255,220,150',
  agua: '60,150,255',
  hielo: '150,220,255',
  planta: '110,220,90',
  veneno: '180,80,230',
  lodo: '190,140,80',
  acido: '180,230,60',
  sombra: '120,70,190',
  psi: '255,90,180',
  elec: '255,225,90',
  dragon: '100,120,255',
  metal: '200,215,240',
  hada: '255,150,205',
  luz: '255,245,215',
  viento: '190,225,245',
  lucha: '255,140,70',
  roca: '190,165,120',
  oscuro: '90,80,140',
  bicho: '190,220,70',
  arena: '230,195,120',
  oro: '255,205,70',
  cura: '110,235,140',
  rojo: '255,70,80',
  aural: '90,190,255',
  rosa: '255,130,230',
  n: '255,130,40',
};

/** Every colour a dot can be */
export const COLOURS = [
  ...new Set([
    ...Object.values(FUELS)
      .flat()
      .map(([colour]) => colour),
    ...BOLT.map(([colour]) => colour),
    ...Object.values(P5).flat(),
    ...'#ffffff #565a70 #7a7f96 #2c2a3e #3a2238 #c92a4a #ffc46b #7a22b8 #d865ff #ffe6ff #1f9f8c #2fd3b0 #5ff0cf #c8fff0 #e6fff6'.split(
      ' ',
    ),
  ]),
];
