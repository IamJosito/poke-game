import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GuestProgressService } from '../../services/guest-progress.service';
import { snapshotHtml } from '../../testing/html';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { CardComponent } from './card.component';

@Component({
  template: `<app-card heading="Sound" headingId="sound-heading">
    <p>Content</p>
    <button cardActions type="button" class="card-button card-button--ghost">Cancel</button>
    <button cardActions type="button" class="card-button">Save</button>
  </app-card>`,
  imports: [CardComponent],
})
class HostComponent {}

@Component({
  template: `<app-card heading="Credits" headingId="credits-heading"><p>Thanks</p></app-card>`,
  imports: [CardComponent],
})
class NoActionsHostComponent {}

describe('CardComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup<T>(host: new () => T = HostComponent as new () => T) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(host);
    await fixture.whenStable();
    const card = () => (fixture.nativeElement as HTMLElement).querySelector('article')!;
    return { fixture, card };
  }

  it('is named by its heading and shows its content on the default card style', async () => {
    const { card } = await setup();

    expect(card().getAttribute('aria-labelledby')).toBe('sound-heading');
    expect(card().querySelector('#sound-heading')!.textContent!.trim()).toBe('Sound');
    expect(card().dataset['style']).toBe(findCardStyle(null).id);
    expect(snapshotHtml(card())).toMatchSnapshot();
  });

  it('puts the actions at the foot, the second one first and the main one last', async () => {
    const { card } = await setup();

    const actions = card().querySelector('[data-card-actions]')!;
    expect(card().lastElementChild).toBe(actions);
    expect([...actions.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Cancel',
      'Save',
    ]);
  });

  it('leaves the foot empty, and so hidden, when there are no actions', async () => {
    const { card } = await setup(NoActionsHostComponent);

    const actions = card().querySelector('[data-card-actions]')!;
    expect(actions.childElementCount).toBe(0);
    expect(actions.classList).toContain('empty:hidden');
  });

  it('is painted with the card style the trainer chose', async () => {
    const { fixture, card } = await setup();

    TestBed.inject(GuestProgressService).setTrainer({ cardStyle: 'ocean' });
    await fixture.whenStable();

    expect(card().dataset['style']).toBe('ocean');
    expect(card().style.getPropertyValue('--card-background')).toBe(
      findCardStyle('ocean').colors.background,
    );
  });
});
