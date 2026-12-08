import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GuestProgressService } from '../../services/guest-progress.service';
import { snapshotHtml } from '../../testing/html';
import { findCardStyle } from '../../Trainer/catalog/catalog';
import { SettingsCardComponent } from './settings-card.component';

@Component({
  template: `<app-settings-card heading="Sound" headingId="sound-heading">
    <p>Content</p>
  </app-settings-card>`,
  imports: [SettingsCardComponent],
})
class HostComponent {}

describe('SettingsCardComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HostComponent);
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
