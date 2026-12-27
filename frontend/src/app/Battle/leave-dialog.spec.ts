import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../testing/html';
import { LeaveDialogComponent } from './leave-dialog';

describe('LeaveDialogComponent', () => {
  function setup() {
    const fixture = TestBed.createComponent(LeaveDialogComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const said: string[] = [];
    fixture.componentInstance.left.subscribe(() => said.push('left'));
    fixture.componentInstance.stayed.subscribe(() => said.push('stayed'));
    const click = (selector: string) => element.querySelector<HTMLElement>(selector)!.click();
    return { element, said, click };
  }

  it('asks with the button that gives up first', () => {
    expect(snapshotHtml(setup().element)).toMatchSnapshot();
  });

  it('keeps battling with the close button, the main one and Escape', () => {
    const { element, said, click } = setup();

    click('[data-close-x]');
    click('[data-stay]');
    element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    click('[data-leave]');

    expect(said).toEqual(['stayed', 'stayed', 'stayed', 'left']);
  });

  it('tells apart leaving a battle that waits and giving it up', () => {
    const fixture = TestBed.createComponent(LeaveDialogComponent);
    fixture.componentRef.setInput('waits', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const paused = vi.fn();
    fixture.componentInstance.paused.subscribe(paused);

    expect(element.querySelector('[data-leave]')!.textContent).toContain('Give up');
    element.querySelector<HTMLElement>('[data-pause]')!.click();
    expect(paused).toHaveBeenCalledOnce();
  });
});
