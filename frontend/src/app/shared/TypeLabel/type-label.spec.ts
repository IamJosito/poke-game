import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../services/language.service';
import { snapshotHtml } from '../../testing/html';
import { TypeLabelComponent } from './type-label';
import { POKEMON_TYPES, typeColor, typeIconUrl } from './type-style';

describe('TypeLabelComponent', () => {
  afterEach(() => localStorage.clear());

  it('shows the icon and the name of the type, following the language', async () => {
    const fixture = TestBed.createComponent(TypeLabelComponent);
    fixture.componentRef.setInput('type', 'fire');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent!.trim()).toBe('Fire');
    expect(snapshotHtml(element)).toMatchSnapshot();

    TestBed.inject(LanguageService).use('es');
    await TestBed.inject(LanguageService).ready();
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    expect(element.textContent!.trim()).toBe('Fuego');
  });

  it('shows three letters where the name does not fit, and still says it whole', async () => {
    const fixture = TestBed.createComponent(TypeLabelComponent);
    fixture.componentRef.setInput('type', 'electric');
    fixture.componentRef.setInput('short', true);
    await fixture.whenStable();
    const label = (fixture.nativeElement as HTMLElement).querySelector('.pg-type')!;

    expect(label.textContent).toBe('ELE');
    expect(label.getAttribute('aria-label')).toBe('Electric');
  });

  it('has an icon and a colour for every type', () => {
    expect(
      Object.fromEntries(POKEMON_TYPES.map((type) => [type, [typeIconUrl(type), typeColor(type)]])),
    ).toMatchSnapshot();
  });
});
