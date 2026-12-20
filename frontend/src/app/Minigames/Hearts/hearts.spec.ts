import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { HeartsComponent } from './hearts';

describe('HeartsComponent', () => {
  it('fills a heart for each attempt left', async () => {
    const fixture = TestBed.createComponent(HeartsComponent);
    fixture.componentRef.setInput('left', 2);
    fixture.componentRef.setInput('total', 3);
    fixture.componentRef.setInput('label', 'memory.attempts');
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('[data-heart="full"]')).toHaveLength(2);
    expect(element.querySelectorAll('[data-heart="empty"]')).toHaveLength(1);
    expect(element.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('Attempts: 2');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
