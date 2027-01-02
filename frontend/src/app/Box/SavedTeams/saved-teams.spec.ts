import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SavedTeams } from '../../models/saved-team.model';
import { SAVED_TEAMS_URL } from '../../services/saved-team.service';
import { CaptureStore } from '../../store/capture.store';
import { PokemonStore } from '../../store/pokemon.store';
import { snapshotHtml } from '../../testing/html';
import { savedTeams } from '../../testing/saved-teams';
import { storeSession } from '../../testing/session';
import { SavedTeamsComponent } from './saved-teams';

const POKEMONS = [
  { id: 1, displayName: 'Bulbasaur' },
  { id: 2, displayName: 'Ivysaur' },
];

describe('SavedTeamsComponent', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function setup(answer: SavedTeams | null = savedTeams()) {
    storeSession();
    const reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CaptureStore, useValue: { reloadCopies: reload } },
        { provide: PokemonStore, useValue: { pokemons: signal(POKEMONS) } },
      ],
    });
    const fixture = TestBed.createComponent(SavedTeamsComponent);
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    const element = fixture.nativeElement as HTMLElement;
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    const list = http.expectOne(SAVED_TEAMS_URL);
    if (answer) {
      list.flush(answer);
    } else {
      list.flush({}, { status: 500, statusText: 'Error' });
    }
    await fixture.whenStable();

    const click = async (selector: string) => {
      element.querySelector<HTMLButtonElement>(selector)!.click();
      await fixture.whenStable();
    };
    const row = (slot: number, button: string) => click(`[data-slot="${slot}"] ${button}`);
    const foot = () =>
      element.querySelector('[data-foot]')!.textContent!.replace(/\s+/g, ' ').trim();
    const type = async (value: string) => {
      const input = element.querySelector<HTMLInputElement>('[data-name-input]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    /** Answers the request that is on its way */
    const reply = async (method: string, url: string, body: unknown, status = 200) => {
      const request = http.expectOne({ method, url });
      request.flush(body as object, { status, statusText: status === 200 ? 'OK' : 'Error' });
      await fixture.whenStable();
      return request.request.body;
    };

    return { fixture, element, http, click, row, foot, type, reply, reload, closed };
  }

  it('lists the five slots, the team in use and the free ones', async () => {
    const { element, foot } = await setup();

    expect(element.querySelectorAll('[data-slot]')).toHaveLength(5);
    expect(element.querySelectorAll('[data-in-use]')).toHaveLength(1);
    expect(element.querySelectorAll('[data-away]')).toHaveLength(2);
    expect(foot()).toBe('"Use" changes your team. The floppy disk saves the one you have.');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('saves the current team in a free slot with a name', async () => {
    const { element, row, type, click, reply, foot } = await setup();
    await row(3, '[data-save]');

    expect(element.querySelector<HTMLButtonElement>('[data-confirm]')!.disabled).toBe(true);
    await type(' Electric ');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-confirm]');

    const body = await reply('PUT', `${SAVED_TEAMS_URL}/3`, savedTeams());
    expect(body).toEqual({ name: 'Electric' });
    expect(foot()).toContain('floppy disk');
  });

  it('asks before saving over another team, and keeps its name', async () => {
    const { element, row, click, reply, foot, http } = await setup();
    await row(1, '[data-overwrite]');

    expect(foot()).toContain('Save your current team over "League"?');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-cancel]');
    http.expectNone(`${SAVED_TEAMS_URL}/1`);

    await row(1, '[data-overwrite]');
    await click('[data-confirm]');
    expect(await reply('PUT', `${SAVED_TEAMS_URL}/1`, savedTeams())).toEqual({});
  });

  it('opens the options of a team and renames it', async () => {
    const { element, row, type, click, reply, foot } = await setup();
    await row(1, '[data-options]');

    expect(foot()).toBe('Rename or delete the team "League".');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-rename]');
    expect(element.querySelector<HTMLInputElement>('[data-name-input]')!.value).toBe('League');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await type('Johto');
    await click('[data-confirm]');

    expect(await reply('PATCH', `${SAVED_TEAMS_URL}/1`, savedTeams())).toEqual({ name: 'Johto' });
  });

  it('closes the options with a second press', async () => {
    const { element, row } = await setup();

    await row(1, '[data-options]');
    await row(1, '[data-options]');

    expect(element.querySelector('[data-menu]')).toBeNull();
  });

  it('asks before deleting a team', async () => {
    const { element, row, click, reply, foot } = await setup();
    await row(1, '[data-options]');
    await click('[data-remove]');

    expect(foot()).toContain('Delete the team "League"? Its Pokémon stay as they are.');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-confirm]');

    await reply('DELETE', `${SAVED_TEAMS_URL}/1`, { slots: 5, teams: [] });
    expect(element.querySelectorAll('[data-save]')).toHaveLength(5);
  });

  it('uses a team with one tap and says so', async () => {
    const { element, row, reply, reload, foot } = await setup();
    await row(1, '[data-use]');

    await reply('POST', `${SAVED_TEAMS_URL}/1/use`, savedTeams());

    expect(foot()).toBe('You now have the team "League".');
    expect(reload).toHaveBeenCalled();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says who is missing before using the rest', async () => {
    const { element, row, click, reply, foot } = await setup();
    await row(2, '[data-use]');

    expect(foot()).toContain(
      'Snorlax is at the Farm and Ivysaur is no longer in your Box. Their places will be left free.',
    );
    expect(foot()).toContain('Use the other one');
    expect(snapshotHtml(element)).toMatchSnapshot();
    await click('[data-confirm]');

    await reply('POST', `${SAVED_TEAMS_URL}/2/use`, savedTeams());
  });

  it('tells one at the Daycare apart from one at the Farm', async () => {
    const answer = savedTeams();
    answer.teams[2].members[2] = { ...answer.teams[2].members[2], state: 'daycare' };
    const { row, foot } = await setup(answer);

    await row(2, '[data-use]');

    expect(foot()).toContain('Snorlax is at the Farm and Ivysaur is at the Daycare.');
  });

  it('changes nothing when none of them is available', async () => {
    const answer = savedTeams();
    answer.teams[1].members.forEach((member) => (member.state = 'gone'));
    const { row, foot, http } = await setup(answer);

    await row(1, '[data-use]');

    expect(foot()).toBe('None of its Pokémon is available. Your team does not change.');
    http.expectNone(`${SAVED_TEAMS_URL}/1/use`);
  });

  it.each([
    ['BOXES_FULL', 'Your Boxes are full'],
    ['ITEM_REPEATED', 'A team cannot repeat an item'],
    ['NONE_AVAILABLE', 'None of its Pokémon is available'],
    [undefined, 'That did not work'],
  ])('says why the team could not be used: %s', async (code, message) => {
    const { row, reply, foot, http } = await setup();
    await row(1, '[data-use]');

    await reply('POST', `${SAVED_TEAMS_URL}/1/use`, { code }, 409);
    http.expectOne(SAVED_TEAMS_URL).flush(savedTeams());

    expect(foot()).toContain(message);
  });

  it('can ask again when the list does not load, and closes', async () => {
    const { element, click, reply, closed } = await setup(null);

    expect(element.textContent).toContain('The saved teams could not be loaded.');
    await click('[data-retry]');
    await reply('GET', SAVED_TEAMS_URL, savedTeams());
    expect(element.querySelectorAll('[data-slot]')).toHaveLength(5);

    await click('[data-close-x]');
    expect(closed).toHaveBeenCalled();
  });
});
