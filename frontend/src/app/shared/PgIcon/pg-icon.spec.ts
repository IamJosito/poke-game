import { TestBed } from '@angular/core/testing';
import { PG_ICONS, PgIconComponent } from './pg-icon';

describe('PgIconComponent', () => {
  function render(name: keyof typeof PG_ICONS, size?: number) {
    const fixture = TestBed.createComponent(PgIconComponent);
    fixture.componentRef.setInput('name', name);
    if (size) {
      fixture.componentRef.setInput('size', size);
    }
    TestBed.tick();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws paths, rectangles and circles at the size asked, in the colour of the text', () => {
    const card = render('card', 22);

    expect(card.querySelector('svg')?.getAttribute('width')).toBe('22');
    expect(card.querySelector('svg')?.getAttribute('stroke')).toBe('currentColor');
    expect(card.querySelector('rect')?.getAttribute('rx')).toBe('2');
    expect(card.querySelector('circle')?.getAttribute('r')).toBe('2');
    expect(card.querySelectorAll('path')).toHaveLength(1);
  });

  it('draws every icon of the set, at 19 pixels by default', () => {
    for (const name of Object.keys(PG_ICONS) as (keyof typeof PG_ICONS)[]) {
      const icon = render(name);
      expect(icon.querySelector('svg')?.getAttribute('width'), name).toBe('19');
      expect(icon.querySelectorAll('path, rect, circle').length, name).toBeGreaterThan(0);
    }
  });
});
