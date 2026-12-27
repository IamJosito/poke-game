import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LanguageService } from '../../services/language.service';
import { FilterChipsComponent, FilterOption } from '../FilterChips/filter-chips';
import { SpritePlaceDirective } from '../SpriteList/sprite-list';
import { TranslatePipe } from '../TranslatePipe/translate.pipe';
import { ICON_SECTIONS } from './icon-catalog';
import { iconSrc } from './icon-source';

/** Icons added to the grid at once; some folders have thousands */
export const ICONS_PAGE = 120;

/**
 * Chooses an image among the ones of the game and of PokeAPI, by section and folder, searched by
 * file name inside the folder.
 */
@Component({
  selector: 'app-icon-picker',
  templateUrl: './icon-picker.html',
  host: { class: 'flex flex-col gap-2' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FilterChipsComponent, SpritePlaceDirective],
})
export class IconPickerComponent {
  private readonly languageService = inject(LanguageService);

  readonly selected = input.required<string>();
  readonly chosen = output<string>();

  protected readonly iconSrc = iconSrc;
  protected readonly sectionId = signal(ICON_SECTIONS[0].id);
  protected readonly folderId = signal(ICON_SECTIONS[0].folders[0].id);
  protected readonly query = signal('');
  private readonly shown = signal(ICONS_PAGE);

  private readonly section = computed(() =>
    ICON_SECTIONS.find(({ id }) => id === this.sectionId())!,
  );
  private readonly folder = computed(() =>
    this.section().folders.find(({ id }) => id === this.folderId())!,
  );
  protected readonly sections = computed((): FilterOption[] =>
    ICON_SECTIONS.map(({ id, labelKey }) => ({
      id,
      label: this.languageService.translate(labelKey),
    })),
  );
  protected readonly folders = computed((): FilterOption[] =>
    this.section().folders.map(({ id, labelKey, params }) => ({
      id,
      label: this.languageService.translate(labelKey, params),
    })),
  );
  private readonly found = computed(() => {
    const query = this.query().trim().toLowerCase();
    const icons = this.folder().icons();
    return query ? icons.filter(({ name }) => name.toLowerCase().includes(query)) : icons;
  });
  protected readonly icons = computed(() => this.found().slice(0, this.shown()));
  protected readonly hasMore = computed(() => this.found().length > this.shown());

  protected chooseSection(id: string): void {
    this.sectionId.set(id);
    this.chooseFolder(this.section().folders[0].id);
  }

  protected chooseFolder(id: string): void {
    this.folderId.set(id);
    this.query.set('');
    this.shown.set(ICONS_PAGE);
  }

  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.shown.set(ICONS_PAGE);
  }

  protected showMore(): void {
    this.shown.update((shown) => shown + ICONS_PAGE);
  }
}
