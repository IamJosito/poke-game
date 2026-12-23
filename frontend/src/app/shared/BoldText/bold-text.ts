import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslationKey } from '../../i18n/translations';
import { LanguageService } from '../../services/language.service';

/** A text of the app with what goes in its gaps in bold, but for the names in `plain` */
@Component({
  selector: 'app-bold-text',
  template: `
    @for (part of parts(); track $index) {
      @if (part.bold) {
        <b>{{ part.text }}</b>
      } @else {
        <ng-container>{{ part.text }}</ng-container>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoldTextComponent {
  private readonly language = inject(LanguageService);

  readonly key = input.required<TranslationKey>();
  readonly params = input<Record<string, string | number>>({});
  readonly plain = input<readonly string[]>([]);

  protected readonly parts = computed(() =>
    // Without its values, the text keeps its gaps
    this.language
      .translate(this.key())
      .split(/\{(\w+)\}/)
      .map((text, index) =>
        index % 2
          ? { text: String(this.params()[text] ?? ''), bold: !this.plain().includes(text) }
          : { text, bold: false },
      )
      .filter(({ text }) => text !== ''),
  );
}
