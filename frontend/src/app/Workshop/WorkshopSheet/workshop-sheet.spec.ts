import { TestBed } from '@angular/core/testing';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { WorkshopSheetComponent } from './workshop-sheet';

describe('WorkshopSheetComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  async function setup() {
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    const fixture = TestBed.createComponent(WorkshopSheetComponent);
    fixture.componentRef.setInput('heading', 'Recipe book');
    await fixture.whenStable();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog')!;
    return { fixture, element, dialog, play, closed: () => closed };
  }

  it('is a card from the bottom that sounds as it opens', async () => {
    const { element, play } = await setup();

    expect(play).toHaveBeenCalledWith('open');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('closes with its button, with Escape and by pressing outside it', async () => {
    const { element, dialog, play, closed } = await setup();
    const escape = new Event('cancel', { cancelable: true });

    element.querySelector<HTMLElement>('[data-close-x]')!.click();
    dialog.dispatchEvent(escape);
    element.querySelector('h2')!.click();
    dialog.click();

    expect(closed()).toBe(3);
    expect(escape.defaultPrevented).toBe(true);
    expect(play.mock.calls.filter(([effect]) => effect === 'close')).toHaveLength(3);
  });
});
