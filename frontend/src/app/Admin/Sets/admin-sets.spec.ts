import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BatchSet } from '../../models/admin.model';
import { ADMIN_URL } from '../../services/admin.service';
import { AUTH_URL } from '../../services/auth.service';
import { CAPTURES_URL } from '../../services/capture.service';
import { FIRST_GENERATION_URL } from '../../services/pokemon.service';
import { ToastService } from '../../shared/Toast/toast.service';
import { AdminStore } from '../../store/admin.store';
import { snapshotHtml } from '../../testing/html';
import { pokemonListResponse } from '../../testing/pokemon';
import { OAK_ADMIN_SESSION, storeSession } from '../../testing/session';
import { AdminSetsComponent } from './admin-sets';

const SETS_URL = `${ADMIN_URL}/sets`;
const STARTING_URL = `${ADMIN_URL}/starting-batch`;
const BALLS: BatchSet = {
  id: 4,
  name: 'Balls',
  icon: 'sprites:sprites/items/poke-ball.png',
  iconUrl: '/api/set-icons/1',
  resources: [{ itemId: 'poke-ball', quantity: 30 }],
  limit: { uses: 5, reset: 'DAILY' },
  expired: false,
};

describe('AdminSetsComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(sets: BatchSet[] | 'fail' = [BALLS]) {
    storeSession(OAK_ADMIN_SESSION);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminSetsComponent);
    const element = fixture.nativeElement as HTMLElement;
    /** Answers what the stores ask for on their own, which the tests do not look at */
    const background = () => {
      TestBed.tick();
      http.match(`${AUTH_URL}/me`).forEach((request) => request.flush(OAK_ADMIN_SESSION.user));
      http.match(CAPTURES_URL).forEach((request) => request.flush({ captures: [] }));
      http.match('/api/wallet').forEach((request) => request.flush({}));
    };
    const settle = async () => {
      background();
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
      element.querySelector<T>(selector)!;
    const click = async (selector: string) => {
      find(selector).click();
      await settle();
    };
    const answerLists = async (found: BatchSet[]) => {
      http.expectOne(SETS_URL).flush({ sets: found });
      await settle();
      http.expectOne(STARTING_URL).flush({ resources: [{ itemId: 'poke-ball', quantity: 10 }] });
      await settle();
    };
    TestBed.tick();
    http.expectOne(FIRST_GENERATION_URL).flush(pokemonListResponse('bulbasaur'));
    if (sets === 'fail') {
      http.expectOne(SETS_URL).flush('boom', { status: 500, statusText: 'Error' });
      await settle();
    } else {
      await answerLists(sets);
    }
    const lastToast = () => TestBed.inject(ToastService).toasts().at(-1);
    return { element, http, find, click, settle, answerLists, lastToast, navigate };
  }

  it('lists the sets with their icon and the starting batch', async () => {
    const { element } = await setup();

    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('shows the limit of each set and marks the expired ones', async () => {
    const limit = { uses: 2, reset: 'DATES', from: '2026-01-01', to: '2026-01-31' } as const;
    const { find } = await setup([{ ...BALLS, limit, expired: true }]);

    expect(find('[data-limit]').textContent).toContain(
      '2 uses a day from Jan 1, 2026 to Jan 31, 2026',
    );
    expect(find('[data-expired]').textContent).toContain('Expired');
  });

  it('says there are no sets yet', async () => {
    const { element } = await setup([]);

    expect(element.querySelector('[data-no-sets]')).not.toBeNull();
  });

  it('asks again when the lists could not be loaded', async () => {
    const { element, click, answerLists } = await setup('fail');

    expect(element.querySelector('[data-load-error]')).not.toBeNull();
    await click('[data-load-error] button');
    await answerLists([BALLS]);
    expect(element.querySelector('[data-set="4"]')).not.toBeNull();
  });

  it('gives a set to the own account and says what did not fit', async () => {
    const { http, click, settle, lastToast } = await setup();
    const apply = async (applied: number) => {
      await click('[data-apply]');
      const request = http.expectOne(`${SETS_URL}/4/apply`);
      expect(request.request.method).toBe('POST');
      request.flush({ resources: [{ itemId: 'poke-ball', quantity: 30, applied }] });
      // The own account is asked again for what changed
      await new Promise((resolve) => setTimeout(resolve));
      await settle();
    };

    await apply(30);
    expect(lastToast()?.message).toBe('Batch “Balls” applied to your account');
    await apply(5);
    expect(lastToast()?.message).toContain('5/30');
    await apply(0);
    expect(lastToast()?.message).toBe('Nothing changed on the account of oak');
  });

  it('takes a set to the resources screen', async () => {
    const { click, navigate } = await setup();

    await click('[data-load]');

    expect(TestBed.inject(AdminStore).takeLoadedBatch()).toEqual(BALLS.resources);
    expect(navigate).toHaveBeenCalledWith('/admin/resources');
  });

  it('edits a set, showing why it was refused', async () => {
    const { element, http, find, click, settle, lastToast } = await setup();

    await click('[data-edit]');
    expect(find<HTMLInputElement>('[data-set-name]').value).toBe('Balls');
    await click('[data-save]');
    http
      .expectOne(`${SETS_URL}/4`)
      .flush({ code: 'ICON_UNAVAILABLE' }, { status: 502, statusText: 'Bad Gateway' });
    await settle();
    expect(find('[data-set-error]').textContent).toContain('Could not download the icon');

    await click('[data-save]');
    const request = http.expectOne(`${SETS_URL}/4`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Balls',
      icon: BALLS.icon,
      resources: BALLS.resources,
      limit: BALLS.limit,
    });
    request.flush({ ...BALLS, name: 'More balls' });
    await settle();
    expect(element.querySelector('[data-set-modal]')).toBeNull();
    expect(find('[data-set="4"]').textContent).toContain('More balls');
    expect(lastToast()?.message).toBe('Batch “More balls” saved');
  });

  it('edits the starting batch, and saves it as a new set', async () => {
    const { element, http, find, click, settle } = await setup();

    await click('[data-edit-starting]');
    await click('[data-set-modal] [data-step="10"]');
    await click('[data-save]');
    const put = http.expectOne(STARTING_URL);
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ resources: [{ itemId: 'poke-ball', quantity: 20 }] });
    put.flush(put.request.body);
    await settle();
    expect(find('[data-starting-line]').textContent).toContain('× 20');

    await click('[data-save-starting]');
    const name = find<HTMLInputElement>('[data-set-name]');
    name.value = 'Start';
    name.dispatchEvent(new Event('input'));
    await settle();
    await click('[data-save]');
    const post = http.expectOne(SETS_URL);
    expect(post.request.method).toBe('POST');
    post.flush({ ...BALLS, id: 5, name: 'Start' });
    await settle();
    expect(element.querySelectorAll('[data-set]')).toHaveLength(2);
  });

  it('deletes a set once confirmed, and reloads when it was already gone', async () => {
    const { element, http, click, settle, answerLists, lastToast } = await setup();

    await click('[data-delete]');
    await click('dialog [data-confirm]');
    http
      .expectOne(`${SETS_URL}/4`)
      .flush({ code: 'SET_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(lastToast()?.message).toBe('That batch is gone.');
    await answerLists([BALLS]);

    await click('[data-delete]');
    await click('dialog [data-confirm]');
    const request = http.expectOne(`${SETS_URL}/4`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(element.querySelector('[data-set]')).toBeNull();
    expect(lastToast()?.message).toBe('Batch “Balls” deleted');
  });
});
