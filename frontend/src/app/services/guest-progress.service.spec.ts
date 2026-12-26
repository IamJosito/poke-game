import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PokemonCopy } from '../models/capture.model';
import { copyOf } from '../testing/captures';
import { GUEST_PROGRESS_KEY, GuestProgressService } from './guest-progress.service';

const COPY: PokemonCopy = copyOf({
  capturedAt: '2026-12-07T10:00:00.000Z',
  shiny: false,
});

describe('GuestProgressService', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  function setup(platform = 'browser') {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: platform }] });
    return TestBed.inject(GuestProgressService);
  }

  it('keeps the copies and the look in the browser, and reads them back', () => {
    const service = setup();

    service.setCopies([COPY]);
    service.setTrainer({ trainerSprite: 'lyra' });
    service.setTrainer({ cardStyle: 'night' });

    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toMatchSnapshot('stored');
    TestBed.resetTestingModule();
    const again = setup();
    expect({ copies: again.copies(), trainer: again.trainer() }).toEqual({
      copies: [COPY],
      trainer: { trainerSprite: 'lyra', cardStyle: 'night' },
    });
  });

  it('keeps the theme chosen, and forgets one the app does not have', () => {
    setup().setTrainer({ theme: 'league' });
    TestBed.resetTestingModule();
    expect(setup().trainer()).toEqual({ theme: 'league' });

    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify({ trainer: { theme: 'johto' } }));
    TestBed.resetTestingModule();
    expect(setup().trainer()).toEqual({});
  });

  it('keeps the sound pack chosen, and forgets one the app does not have', () => {
    setup().setTrainer({ soundStyle: 'neon' });
    TestBed.resetTestingModule();
    expect(setup().trainer()).toEqual({ soundStyle: 'neon' });

    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify({ trainer: { soundStyle: 'polka' } }));
    TestBed.resetTestingModule();
    expect(setup().trainer()).toEqual({});
  });

  it('keeps the id a visitor goes by on the server, until what they caught is gone', () => {
    const service = setup();

    service.setCopies([COPY]);
    service.setGuestId('guest-1');
    service.setTrainer({ theme: 'kanto', language: 'es' });
    TestBed.resetTestingModule();
    const again = setup();
    expect(again.guestId()).toBe('guest-1');

    again.clearCaught();
    expect(again.guestId()).toBeNull();
    expect(again.copies()).toEqual([]);
    expect(again.trainer()).toEqual({ theme: 'kanto', language: 'es' });
  });

  it('forgets the money of a visitor who had some, and what they bought with it', () => {
    const payload = btoa(JSON.stringify({ cosmetics: ['theme:forest', 'trainer-sprite:brock'] }));
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [COPY],
        trainer: { theme: 'forest', trainerSprite: 'brock', cardStyle: 'classic', language: 'es' },
        wallet: { pokedollars: 300, shinyTokens: 1, token: `${payload}.signature` },
      }),
    );
    const service = setup();

    expect(service.copies()).toEqual([COPY]);
    expect(service.trainer()).toEqual({ cardStyle: 'classic', language: 'es' });
    service.setCopies([COPY]);
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).not.toContain('wallet');
  });

  it('keeps the look of a visitor whose wallet cannot be read', () => {
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({ trainer: { theme: 'forest' }, wallet: { token: 'nonsense' } }),
    );

    expect(setup().trainer()).toEqual({ theme: 'forest' });
  });

  it('follows what another tab does', () => {
    const service = setup();
    service.setCopies([COPY]);

    localStorage.removeItem(GUEST_PROGRESS_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
    expect(service.copies()).toEqual([COPY]);
    window.dispatchEvent(new StorageEvent('storage', { key: GUEST_PROGRESS_KEY }));
    expect(service.copies()).toEqual([]);
  });

  it('reads copies kept before they could be protected or be shiny as neither', () => {
    const { protected: _, shiny: __, ...older } = COPY;
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [older, { ...COPY, id: 2, protected: true, shiny: true }],
        trainer: {},
      }),
    );

    expect(
      setup()
        .copies()
        .map((copy) => [copy.protected, copy.shiny]),
    ).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it('puts the team visitors once had in the Boxes, and reads copies kept before the team was there', () => {
    const { teamSlot: _, nickname: __, ...older } = COPY;
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({
        copies: [
          older,
          { ...COPY, id: 2, box: null, slot: null, teamSlot: 0, nickname: 'Sparky' },
          // Neither in the Boxes nor in the team
          { ...COPY, id: 3, box: null, slot: null },
        ],
        trainer: {},
      }),
    );

    expect(
      setup()
        .copies()
        .map(({ id, box, slot, teamSlot, nickname }) => ({ id, box, slot, teamSlot, nickname })),
    ).toEqual([
      { id: 1, box: 1, slot: 0, teamSlot: null, nickname: null },
      { id: 2, box: 1, slot: 1, teamSlot: null, nickname: 'Sparky' },
    ]);
  });

  it('drops copies kept before they had stats', () => {
    const { level: _, ...older } = COPY;
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({ copies: [older, { ...COPY, id: 2 }], trainer: {} }),
    );

    expect(
      setup()
        .copies()
        .map(({ id }) => id),
    ).toEqual([2]);
  });

  it('forgets everything once nothing is left', () => {
    const service = setup();
    service.setCopies([COPY]);
    service.setTrainer({ trainerSprite: 'lyra' });

    service.clearCaught();
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).not.toBeNull();
    service.clearTrainer();
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toBeNull();
  });

  it('ignores what it cannot read', () => {
    localStorage.setItem(GUEST_PROGRESS_KEY, '{nope');
    expect(setup().copies()).toEqual([]);

    TestBed.resetTestingModule();
    localStorage.setItem(
      GUEST_PROGRESS_KEY,
      JSON.stringify({ copies: [COPY, { id: 'x' }], trainer: { trainerSprite: 3 } }),
    );
    const service = setup();
    expect({ copies: service.copies(), trainer: service.trainer() }).toEqual({
      copies: [COPY],
      trainer: {},
    });
  });

  it('goes on in memory when the storage is full', () => {
    const service = setup();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    service.setCopies([COPY]);

    expect(service.copies()).toEqual([COPY]);
  });

  it('keeps nothing on the server', () => {
    const service = setup('server');

    service.setCopies([COPY]);

    expect(service.copies()).toEqual([COPY]);
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toBeNull();
    TestBed.resetTestingModule();
    expect(setup('server').copies()).toEqual([]);
  });
});
