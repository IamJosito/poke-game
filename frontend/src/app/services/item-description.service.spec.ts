import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { itemResponse } from '../testing/item';
import { ITEM_URL, ItemDescriptionService, ItemTexts } from './item-description.service';

describe('ItemDescriptionService', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      service: TestBed.inject(ItemDescriptionService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('takes the newest text of each language up to the latest version used', () => {
    const { service, http } = setup();
    let texts: ItemTexts | undefined;
    service.texts('poke-ball').subscribe((answer) => (texts = answer));

    http
      .expectOne(`${ITEM_URL}/poke-ball`)
      .flush(
        itemResponse(
          ['es', 25, 'Texto\nantiguo'],
          ['es', 32, 'Una bola para\fatrapar Pokémon.'],
          ['es', 33, 'Demasiado nuevo'],
          ['en', 7, 'A ball to catch wild Poké\u00ad\nmon.'],
          ['fr', 32, 'Une Ball.'],
        ),
      );

    expect(texts).toEqual({
      es: 'Una bola para atrapar Pokémon.',
      en: 'A ball to catch wild Pokémon.',
    });
    expect(texts).toMatchSnapshot();
  });

  it('asks only once for each item', () => {
    const { service, http } = setup();

    service.texts('poke-ball').subscribe();
    http.expectOne(`${ITEM_URL}/poke-ball`).flush(itemResponse(['en', 32, 'A ball.']));
    let texts: ItemTexts | undefined;
    service.texts('poke-ball').subscribe((answer) => (texts = answer));

    expect(texts).toEqual({ en: 'A ball.' });
    http.verify();
  });

  it('asks again after a failure', () => {
    const { service, http } = setup();
    const failed = vi.fn();

    service.texts('poke-ball').subscribe({ error: failed });
    http
      .expectOne(`${ITEM_URL}/poke-ball`)
      .flush(null, { status: 500, statusText: 'Server Error' });
    service.texts('poke-ball').subscribe();

    expect(failed).toHaveBeenCalled();
    http.expectOne(`${ITEM_URL}/poke-ball`);
  });
});
