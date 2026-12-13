import { TestBed } from '@angular/core/testing';
import { SetLimit } from '../../models/admin.model';
import { snapshotHtml } from '../../testing/html';
import { LimitEditorComponent } from './limit-editor';

describe('LimitEditorComponent', () => {
  async function setup(limit: SetLimit) {
    const fixture = TestBed.createComponent(LimitEditorComponent);
    fixture.componentRef.setInput('limit', limit);
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const click = (selector: string) => element.querySelector<HTMLElement>(selector)!.click();
    return { element, click, changed };
  }

  it('asks every how often only for hours, days and weeks', async () => {
    const { element, click, changed } = await setup({ uses: 5, reset: 'DAILY' });
    expect(element.querySelector('[data-every]')).toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();

    click('[data-uses] [data-less]');
    expect(changed).toHaveBeenLastCalledWith({ uses: 4, reset: 'DAILY' });
    click('[data-reset="DAYS"]');
    expect(changed).toHaveBeenLastCalledWith({ uses: 5, reset: 'DAYS' });
  });
});
