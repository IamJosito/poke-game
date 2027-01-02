import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** A line of an icon: a path, or a rectangle or circle */
type Shape =
  | { path: string }
  | { rect: [x: number, y: number, width: number, height: number, radius: number] }
  | { circle: [x: number, y: number, radius: number] };

/** The line icons of the new style, drawn on a 24 × 24 grid as in the reference screens */
export const PG_ICONS = {
  lure: [
    {
      path: 'M12 3v9a4 4 0 1 1-8 0M4 12l3 3M12 3a2 2 0 1 0 .01 0M17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14',
    },
  ],
  whistle: [{ circle: [9, 14, 6] }, { path: 'M9 8h12v4h-6M9 14h.01M9 2v3M4 4l2 2' }],
  home: [{ path: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' }],
  story: [{ path: 'M9 4L3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.500zM9 4v13M15 6.500v13' }],
  medal: [
    { path: 'M8 3l4 6 4-6M6 3h12' },
    { circle: [12, 15, 6] },
    { path: 'M12 12.500v5M10 14h2' },
  ],
  battles: [{ path: 'M14.500 17.500L3 6V3h3l11.500 11.500M13 19l6-6M16 16l4 4M19 21l2-2' }],
  arcade: [
    {
      path: 'M7 7h10a5 5 0 0 1 5 5.500c0 3-1 5.500-3 5.500s-2.500-3-4-3H9c-1.500 0-2 3-4 3s-3-2.500-3-5.500A5 5 0 0 1 7 7zM7.500 10v3M6 11.500h3M16 10.500h.01M18 12.500h.01',
    },
  ],
  gathering: [
    { path: 'M12 22v-7M12 3a5 5 0 0 0-4.500 7A4 4 0 0 0 8 17h8a4 4 0 0 0 .500-7A5 5 0 0 0 12 3z' },
  ],
  training: [{ path: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12' }],
  pokedex: [
    { path: 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .500 9 2 2-1.500 5-2 9-2V4c-4 0-7 .500-9 2zM12 6v14' },
  ],
  camp: [{ path: 'M3 20L12 4l9 16zM12 20l-4 0 4-8 4 8z' }],
  box: [{ path: 'M3 8l2-4h14l2 4v12H3zM3 8h18M9 12h6' }],
  card: [
    { rect: [3, 5, 18, 14, 2] },
    { circle: [8.5, 11, 2] },
    { path: 'M13.500 10H18M13.500 14H18M5.800 16c.500-1.300 1.500-2 2.700-2s2.200.700 2.700 2' },
  ],
  shop: [
    { path: 'M2 4h3l2.500 11h11L21 7H6' },
    { circle: [9, 19, 1.5] },
    { circle: [17, 19, 1.5] },
  ],
  workshop: [{ path: 'M14 6l4 4M5 21l9-10M10 7l4-4 7 7-3 3z' }],
  bag: [{ path: 'M6 9a6 6 0 0 1 12 0v11H6zM9 5V3h6v2M9 14h6v3H9z' }],
  settings: [
    { circle: [12, 12, 3.2] },
    {
      path: 'M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100',
    },
  ],
  admin: [{ path: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z' }],
  book: [
    { path: 'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .500 9 2 2-1.500 5-2 9-2V4c-4 0-7 .500-9 2zM12 6v14' },
  ],
  plus: [{ path: 'M12 5v14M5 12h14' }],
  trash: [{ path: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' }],
  team: [
    {
      path: 'M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M16 5a3 3 0 0 1 0 6M18 14.500c2 .700 3.500 2.700 3.500 5.500',
    },
    { circle: [9, 8, 3] },
  ],
  filter: [{ path: 'M3 5h18l-7 8v6l-4 2v-8z' }],
  work: [{ path: 'M6 4.500C13 4.500 19.500 11 19.500 18M14.500 9.500L4 20' }],
  edit: [{ path: 'M4 20h4L19 9l-4-4L4 16z' }],
  logOut: [{ path: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4' }],
  more: [{ path: 'M4 7h16M4 12h16M4 17h16' }],
  dots: [{ path: 'M5 12h.01M12 12h.01M19 12h.01' }],
  save: [{ path: 'M5 3h11l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7' }],
  up: [{ path: 'M12 20V5M5 12l7-7 7 7' }],
  soundOn: [{ path: 'M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11' }],
  soundOff: [{ path: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6' }],
  star: [
    {
      path: 'M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z',
    },
  ],
  globe: [
    { circle: [12, 12, 9] },
    {
      path: 'M3 12h18M12 3c3 3 3.500 6 3.500 9s-.500 6-3.500 9c-3-3-3.500-6-3.500-9s.500-6 3.500-9z',
    },
  ],
  chevron: [{ path: 'M9 5l7 7-7 7' }],
  search: [{ circle: [11, 11, 6.5] }, { path: 'M20 20l-4.300-4.300' }],
  eye: [{ path: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z' }, { circle: [12, 12, 3] }],
  back: [{ path: 'M20 12H5M11 6l-6 6 6 6' }],
  ball: [{ circle: [12, 12, 9] }, { path: 'M3 12h6M15 12h6' }, { circle: [12, 12, 3] }],
  fight: [{ path: 'M14.500 17.500L3 6V3h3l11.500 11.500M13 19l6-6M16 16l4 4' }],
  close: [{ path: 'M6 6l12 12M18 6L6 18' }],
  arrow: [{ path: 'M4 12h15M13 6l6 6-6 6' }],
  trade: [{ path: 'M4 8h14l-3-3M20 16H6l3 3' }],
  target: [{ circle: [12, 12, 9] }, { circle: [12, 12, 4] }, { path: 'M12 12l6-6' }],
  gift: [
    { rect: [3, 9, 18, 12, 1] },
    { path: 'M3 13h18M12 9v12M12 9C10 5 6 5 6 7.500S10 9 12 9zM12 9c2-4 6-4 6-1.500S14 9 12 9z' },
  ],
  lock: [{ rect: [5, 11, 14, 9, 2] }, { path: 'M8 11V8a4 4 0 0 1 8 0v3' }],
  warning: [{ path: 'M12 3l10 18H2zM12 10v5M12 18h.01' }],
  check: [{ path: 'M5 12.500l5 5 9-11' }],
  stats: [{ path: 'M7 20V5M3 9l4-4 4 4M17 4v15M13 15l4 4 4-4' }],
  swap: [{ path: 'M4 8h14l-3-3M20 16H6l3 3' }],
  addFriend: [
    { circle: [9, 8, 3.5] },
    {
      path: 'M2.500 20c0-3.600 2.900-6 6.500-6s6.500 2.400 6.500 6M19 8v6M16 11h6',
    },
  ],
  newGroup: [{ path: 'M3 6h6l2 2h10v11H3zM12 11v5M9.500 13.500h5' }],
  toGroup: [{ path: 'M3 6h6l2 2h10v11H3zM9 13.500h6M13 11l2.500 2.500L13 16' }],
  list: [{ path: 'M8 6h13M8 12h13M8 18h13M3.500 6h.01M3.500 12h.01M3.500 18h.01' }],
  unfold: [{ path: 'M6 9l6 6 6-6' }],
  fold: [{ path: 'M6 15l6-6 6 6' }],
  previous: [{ path: 'M15 5l-7 7 7 7' }],
  repeat: [{ path: 'M20 11a8 8 0 1 0-2.300 6M20 5v6h-6' }],
  clock: [{ circle: [12, 12, 8.5] }, { path: 'M12 7v5l3.500 2' }],
} satisfies Record<string, Shape[]>;

export type PgIconName = keyof typeof PG_ICONS;

/** A line icon of the new style, in the colour of the text around it */
@Component({
  selector: 'app-pg-icon',
  template: `
    <svg
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="flex-shrink: 0"
    >
      @for (shape of shapes(); track $index) {
        @if ('path' in shape) {
          <path [attr.d]="shape.path" />
        } @else if ('rect' in shape) {
          <rect
            [attr.x]="shape.rect[0]"
            [attr.y]="shape.rect[1]"
            [attr.width]="shape.rect[2]"
            [attr.height]="shape.rect[3]"
            [attr.rx]="shape.rect[4]"
          />
        } @else {
          <circle
            [attr.cx]="shape.circle[0]"
            [attr.cy]="shape.circle[1]"
            [attr.r]="shape.circle[2]"
          />
        }
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
})
export class PgIconComponent {
  readonly name = input.required<PgIconName>();
  readonly size = input(19);

  protected shapes(): readonly Shape[] {
    return PG_ICONS[this.name()];
  }
}
