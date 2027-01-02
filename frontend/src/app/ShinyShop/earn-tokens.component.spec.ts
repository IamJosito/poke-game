import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { WeeklyMission } from '../models/shiny-shop.model';
import { SHINY_TOKENS_URL } from '../services/shiny-shop.service';
import { WALLET_URL } from '../services/wallet.service';
import { snapshotHtml } from '../testing/html';
import { settle } from '../testing/inventory';
import { ASH_SESSION, storeSession } from '../testing/session';
import { EarnTokensComponent } from './earn-tokens.component';

const missionsOf = (catches: number, wins: number, eggs: number): WeeklyMission[] => [
  { id: 'catch-wild', progress: catches, goal: 30, tokens: 1 },
  { id: 'beat-trainers', progress: wins, goal: 20, tokens: 1 },
  { id: 'hatch-eggs', progress: eggs, goal: 3, tokens: 1 },
];

describe('EarnTokensComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup(missions: WeeklyMission[] | null) {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(EarnTokensComponent);
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const update = async () => {
      await settle();
      await fixture.whenStable();
    };
    const answer = async (body: WeeklyMission[] | null) => {
      const request = http.expectOne(SHINY_TOKENS_URL);
      if (body) {
        request.flush({ missions: body });
      } else {
        request.flush(null, { status: 500, statusText: 'Error' });
      }
      await update();
      http
        .match(WALLET_URL)
        .forEach((wallet) => wallet.flush({ pokedollars: 7224, shinyTokens: 12 }));
      await update();
    };
    await update();
    await answer(missions);

    const find = (selector: string) => element.querySelector<HTMLElement>(selector);
    const text = (selector: string) => find(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const screen = () => snapshotHtml(find('main')!);
    return { find, text, screen, update, answer };
  }

  it('shows how far each mission of the week is', async () => {
    const { find, text, screen } = await setup(missionsOf(18, 20, 1));

    expect(text('[data-tokens]')).toBe('12');
    expect(text('[data-mission="catch-wild"]')).toBe('Catch 30 wild Pokémon+1 token 18 / 30');
    expect(find('[data-mission="catch-wild"] i')!.style.width).toBe('60%');
    expect(text('[data-mission="beat-trainers"]')).toContain('Done 20 / 20');
    expect(find('[data-mission="beat-trainers"] .pg-bar')!.classList).toContain('pg-gr');
    expect(find('[data-mission="hatch-eggs"] [data-done]')).toBeNull();
    expect(screen()).toMatchSnapshot();
  });

  it('shows a week not started yet', async () => {
    const { find, screen } = await setup(missionsOf(0, 0, 0));

    expect(find('[data-done]')).toBeNull();
    expect(screen()).toMatchSnapshot();
  });

  it('shows every mission done', async () => {
    const { screen } = await setup(missionsOf(30, 20, 3));

    expect(screen()).toMatchSnapshot();
  });

  it('asks again when the missions did not load', async () => {
    const { find, screen, update, answer } = await setup(null);

    expect(screen()).toMatchSnapshot();

    find('[data-retry]')!.click();
    await update();
    await answer(missionsOf(18, 20, 1));

    expect(find('[data-failed]')).toBeNull();
    expect(find('[data-mission="catch-wild"]')).not.toBeNull();
  });
});
