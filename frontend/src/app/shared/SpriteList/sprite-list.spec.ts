import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SpriteListDirective, SpritePlaceDirective } from './sprite-list';

@Component({
  template: `
    <ul appSpriteList>
      @for (id of ids(); track id) {
        <li appSpritePlace #place="spritePlace" [id]="'place-' + id">
          @if (place.near()) {
            <img alt="" />
          }
        </li>
      }
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SpriteListDirective, SpritePlaceDirective],
})
class ListComponent {
  readonly ids = signal([1, 2, 3]);
}

describe('SpriteListDirective', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup() {
    const fixture = TestBed.createComponent(ListComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const shown = () => [...element.querySelectorAll('li:has(img)')].map(({ id }) => id);
    return { fixture, element, shown };
  }

  it('shows each sprite as its place gets near the screen, and keeps it', async () => {
    const watched = new Set<Element>();
    const disconnect = vi.fn();
    let options: IntersectionObserverInit = {};
    let tell: (entries: { target: Element; isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof tell, given: IntersectionObserverInit) {
          tell = callback;
          options = given;
        }
        observe = (place: Element) => watched.add(place);
        unobserve = (place: Element) => watched.delete(place);
        disconnect = disconnect;
      },
    );
    const { fixture, element, shown } = await setup();
    const place = (id: number) => element.querySelector(`#place-${id}`)!;
    expect(options.root).toBe(element.querySelector('ul'));
    expect(watched.size).toBe(3);
    expect(shown()).toEqual([]);

    tell([
      { target: place(1), isIntersecting: true },
      { target: place(2), isIntersecting: false },
    ]);
    await fixture.whenStable();
    expect(shown()).toEqual(['place-1']);
    expect(watched.has(place(1))).toBe(false);

    // The places that leave the list are no longer waited for
    fixture.componentInstance.ids.set([1, 3]);
    await fixture.whenStable();
    expect(shown()).toEqual(['place-1']);
    expect([...watched]).toEqual([place(3)]);

    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
  });

  it('shows them all where the browser cannot tell what is near', async () => {
    const { shown } = await setup();
    expect(shown()).toEqual(['place-1', 'place-2', 'place-3']);
  });
});
