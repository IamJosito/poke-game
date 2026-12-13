import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { WorkshopStore } from '../../store/workshop.store';
import { snapshotHtml } from '../../testing/html';
import { ASH_SESSION, storeSession } from '../../testing/session';
import { flushWorkshop } from '../../testing/workshop';
import { RecipeBookComponent } from './recipe-book';

describe('RecipeBookComponent', () => {
  afterEach(() => localStorage.clear());

  async function setup() {
    storeSession(ASH_SESSION);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(WorkshopStore).show();
    const fixture = TestBed.createComponent(RecipeBookComponent);
    TestBed.tick();
    await flushWorkshop(TestBed.inject(HttpTestingController), {
      unlockedRecipes: ['poke-ball', 'great-ball'],
    });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const balls = () =>
      [...element.querySelectorAll<HTMLElement>('[data-book-recipe]')].map(
        (recipe) => recipe.dataset['bookRecipe'],
      );
    const click = async (selector: string) => {
      element.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    return { fixture, element, balls, click };
  }

  it('shows only the unlocked recipes, with their layout', async () => {
    const { element, balls } = await setup();

    expect(balls().sort()).toEqual(['great-ball', 'poke-ball']);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('has nothing yet for other items', async () => {
    const { element, balls, click } = await setup();

    await click('[data-section="items"]');
    expect(balls()).toEqual([]);
    expect(element.querySelector('[data-no-recipes]')).not.toBeNull();

    await click('[data-section="all"]');
    expect(balls()).toHaveLength(2);
  });

  it('asks for the materials of a recipe to be placed', async () => {
    const { fixture, click } = await setup();
    const filled: string[] = [];
    fixture.componentInstance.fill.subscribe((ball) => filled.push(ball));

    await click('[data-book-recipe="great-ball"] [data-fill]');

    expect(filled).toEqual(['great-ball']);
  });
});
