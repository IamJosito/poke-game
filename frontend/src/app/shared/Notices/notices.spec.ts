import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NOTICE_FETCH, NOTICES_READ_URL, NOTICES_URL } from '../../services/notice.service';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { storeSession } from '../../testing/session';
import { NoticesComponent } from './notices';

const at = '2026-12-01T10:00:00Z';

describe('NoticesComponent', () => {
  afterEach(() => localStorage.clear());

  it('shows the reset first and the gifts sent after it once closed', async () => {
    storeSession();
    TestBed.configureTestingModule({
      imports: [NoticesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NOTICE_FETCH, useValue: () => new Promise(() => undefined) },
      ],
    });
    // The room of a trade is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(NoticesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('dialog')).toBeNull();

    http.expectOne(NOTICES_URL).flush({
      notices: [
        { id: 1, createdAt: at, kind: 'RESET' },
        { id: 2, createdAt: at, kind: 'GIFT', currency: 'shinyTokens', quantity: 2 },
      ],
    });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(element.querySelector('app-reset-notice')).not.toBeNull();
    });
    expect(element.querySelector('app-gift-notice')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    element.querySelector<HTMLButtonElement>('app-reset-notice [data-close]')!.click();
    TestBed.tick();
    expect(http.expectOne(NOTICES_READ_URL).request.body).toEqual({ ids: [1] });
    expect(element.querySelector('app-reset-notice')).toBeNull();
    expect(
      element.querySelector('app-gift-notice [data-gift="currency:shinyTokens"]'),
    ).not.toBeNull();
  });

  it('shows the answers of friends, three at a time, with one sound for all', async () => {
    storeSession();
    TestBed.configureTestingModule({
      imports: [NoticesComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NOTICE_FETCH, useValue: () => new Promise(() => undefined) },
      ],
    });
    const play = vi.spyOn(TestBed.inject(SoundService), 'play');
    // The room of a trade is a deferred block
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(NoticesComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const answers = () =>
      [...element.querySelectorAll<HTMLElement>('[data-answer]')].map(
        ({ dataset }) => dataset['answer'],
      );
    http.expectOne(NOTICES_URL).flush({
      notices: ['TRADE_ACCEPTED', 'TRADE_REJECTED', 'GIFT_ACCEPTED', 'GIFT_REJECTED'].map(
        (kind, index) => ({ id: index + 1, createdAt: at, kind, username: 'Brock', pokemonId: 1 }),
      ),
    });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(answers()).toEqual(['TRADE_ACCEPTED', 'TRADE_REJECTED', 'GIFT_ACCEPTED']);
    });
    expect(play.mock.calls).toEqual([['friendNotice']]);

    element.querySelector<HTMLButtonElement>('[data-close-answer]')!.click();
    TestBed.tick();
    expect(http.expectOne(NOTICES_READ_URL).request.body).toEqual({ ids: [1] });
    expect(answers()).toEqual(['TRADE_REJECTED', 'GIFT_ACCEPTED', 'GIFT_REJECTED']);
  });
});
