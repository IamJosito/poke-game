import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { SegmentedControlComponent } from './segmented-control';

describe('SegmentedControlComponent', () => {
  it('chooses an option with a click or with the arrows', async () => {
    const fixture = TestBed.createComponent(SegmentedControlComponent);
    fixture.componentRef.setInput('options', [
      { id: 'a', label: 'One' },
      { id: 'b', label: 'Two' },
      { id: 'c', label: 'Three' },
    ]);
    fixture.componentRef.setInput('selected', 'a');
    fixture.componentRef.setInput('labelledBy', 'name');
    const chosen: string[] = [];
    fixture.componentInstance.chosen.subscribe((id) => chosen.push(id));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const buttons = element.querySelectorAll('button');
    expect(snapshotHtml(element)).toMatchSnapshot();

    buttons[1].click();
    const press = (key: string) =>
      buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }));
    press('ArrowLeft');
    press('ArrowDown');
    press('Enter');

    expect(chosen).toEqual(['b', 'c', 'b']);
  });
});
