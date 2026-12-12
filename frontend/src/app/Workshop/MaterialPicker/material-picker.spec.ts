import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { MaterialPickerComponent } from './material-picker';

describe('MaterialPickerComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(MaterialPickerComponent);
    const copper = { id: 'copper', name: 'Copper', left: 2 };
    fixture.componentRef.setInput('slot', { row: 1, column: 2, item: null });
    fixture.componentRef.setInput('recent', [copper]);
    fixture.componentRef.setInput('materials', [copper, { id: 'iron', name: 'Iron', left: 0 }]);
    fixture.componentRef.setInput('recipes', [
      { id: 'recipe-great-ball', name: 'Great Ball Recipe' },
    ]);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const find = (selector: string) => element.querySelector<HTMLButtonElement>(selector)!;
    return { fixture, element, find };
  }

  it('shows what was used last, all the materials and the unused recipes', async () => {
    const { element, find } = await setup();

    expect(find('[data-all] [data-pick="iron"]').disabled).toBe(true);
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('says which material or recipe is chosen', async () => {
    const { fixture, find } = await setup();
    const picked: string[] = [];
    fixture.componentInstance.pick.subscribe((id) => picked.push(id));
    fixture.componentInstance.use.subscribe((id) => picked.push(id));

    find('[data-recent] [data-pick="copper"]').click();
    find('[data-use-recipe="recipe-great-ball"]').click();

    expect(picked).toEqual(['copper', 'recipe-great-ball']);
  });
});
