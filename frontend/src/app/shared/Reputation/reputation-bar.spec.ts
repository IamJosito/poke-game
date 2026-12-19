import { TestBed } from '@angular/core/testing';
import { Reputation } from '../../models/reputation.model';
import { snapshotHtml } from '../../testing/html';
import { ReputationBarComponent } from './reputation-bar';

describe('ReputationBarComponent', () => {
  function setup(reputation: Reputation, compact = false) {
    const fixture = TestBed.createComponent(ReputationBarComponent);
    fixture.componentRef.setInput('reputation', reputation);
    fixture.componentRef.setInput('compact', compact);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the level and how far the next one is', () => {
    const element = setup({ level: 2, points: 30, next: 120, locked: false, saved: 0 });

    expect(element.querySelector('[data-level]')!.textContent).toBe('Lv. 2');
    expect(element.querySelector('[data-points]')!.textContent!.trim()).toBe('30/120');
    expect(element.querySelector<HTMLElement>('[data-fill]')!.style.width).toBe('25%');
    expect(element.querySelector('[data-locked="false"]')).not.toBeNull();
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('is locked: a padlock and a grey bar', () => {
    const element = setup({ level: 2, points: 30, next: 120, locked: true, saved: 0 });

    expect(element.querySelector('[data-icon="lock"]')).not.toBeNull();
    expect(element.querySelector('[data-fill]')!.classList).toContain('bg-gray-500');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('writes the level over the bar when big', () => {
    const fixture = TestBed.createComponent(ReputationBarComponent);
    fixture.componentRef.setInput('reputation', {
      level: 7,
      points: 45,
      next: 100,
      locked: false,
      saved: 0,
    });
    fixture.componentRef.setInput('big', true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-level]')!.textContent).toBe('Lv. 7');
    expect(element.querySelector<HTMLElement>('[data-fill]')!.style.width).toBe('45%');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('is full at the last level, and compact leaves the numbers out', () => {
    const last = setup({ level: 10, points: 900, next: null, locked: false, saved: 0 });
    expect(last.querySelector('[data-points]')!.textContent!.trim()).toBe('MAX');
    expect(last.querySelector<HTMLElement>('[data-fill]')!.style.width).toBe('100%');

    TestBed.resetTestingModule();
    const compact = setup({ level: 1, points: 0, next: 50, locked: false, saved: 0 }, true);
    expect(compact.querySelector('[data-points]')).toBeNull();
    expect(snapshotHtml(compact)).toMatchSnapshot();
  });
});
