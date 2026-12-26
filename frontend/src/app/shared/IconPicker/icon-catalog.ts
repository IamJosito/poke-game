import { SPECIES_COUNT } from '../../catalog/species';
import { TranslationKey } from '../../i18n/translations';
import { BALLS } from '../../Minigames/CircleCatch/balls/ball-catalog';
import { TRAINER_SPRITES } from '../../Trainer/catalog/catalog';
import { trainerSpriteUrl } from '../../transformer/trainer.transformer';
import { BERRIES } from '../Wallet/berries';
// The file names of the PokeAPI sprites repository, listed once; folders it lacks are left out
import spriteFolders from './sprite-catalog.json';

export type IconOption = {
  /** As the API takes it */
  icon: string;
  name: string;
};

export type IconFolder = {
  id: string;
  labelKey: TranslationKey;
  params?: Record<string, string>;
  icons: () => IconOption[];
};

export type IconSection = { id: string; labelKey: TranslationKey; folders: IconFolder[] };

/** `poke-ball` of `sprites/items/poke-ball.png` */
function option(source: 'game' | 'sprites', path: string): IconOption {
  const file = path.slice(path.lastIndexOf('/') + 1);
  return { icon: `${source}:${path}`, name: file.slice(0, file.lastIndexOf('.')) };
}

const items = (ids: readonly string[]) =>
  ids.map((id) => option('sprites', `sprites/items/${id}.png`));

const GAME: IconSection = {
  id: 'game',
  labelKey: 'iconPicker.game',
  folders: [
    {
      id: 'balls',
      labelKey: 'adminResources.balls',
      icons: () => items(BALLS.map(({ name }) => name)),
    },
    {
      id: 'berries',
      labelKey: 'adminResources.berries',
      icons: () => items(BERRIES.map(({ id }) => id)),
    },
    {
      id: 'pokemon',
      labelKey: 'resourcePicker.pokemon',
      icons: () =>
        Array.from({ length: SPECIES_COUNT }, (_, index) =>
          option('sprites', `sprites/pokemon/${index + 1}.png`),
        ),
    },
    {
      id: 'trainers',
      labelKey: 'iconPicker.trainers',
      icons: () => TRAINER_SPRITES.map(({ id }) => option('game', trainerSpriteUrl(id))),
    },
  ],
};

/** Name of a folder of the repository: a game generation, numbered items or a key of its own */
function folderLabel(folder: string): Pick<IconFolder, 'labelKey' | 'params'> {
  if (/^[IVX]+$/.test(folder)) {
    return { labelKey: 'iconPicker.generation', params: { numeral: folder } };
  }
  const gen = /^gen(\d)$/.exec(folder);
  return gen
    ? { labelKey: 'iconPicker.gen', params: { number: gen[1] } }
    : { labelKey: `iconFolders.${folder}` as TranslationKey };
}

/** The sections of the icon picker: the one of the game and the folders of the repository */
export const ICON_SECTIONS: readonly IconSection[] = [
  GAME,
  ...['pokemon', 'artwork', 'versions', 'items', 'badges', 'types', 'ribbons'].map((id) => ({
    id,
    labelKey: `iconSections.${id}` as TranslationKey,
    folders: spriteFolders
      .filter(({ section }) => section === id)
      .map(({ folder, dirs }) => ({
        id: folder,
        ...folderLabel(folder),
        icons: () =>
          dirs.flatMap(({ dir, files }) =>
            files.split(' ').map((file) => option('sprites', `${dir}/${file}`)),
          ),
      })),
  })),
];
