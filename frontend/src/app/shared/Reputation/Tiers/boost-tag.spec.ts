import { TestBed } from '@angular/core/testing';
import { ReputationBoost } from '../../../models/reputation.model';
import { snapshotHtml } from '../../../testing/html';
import { BoostTagComponent } from './boost-tag';

describe('BoostTagComponent', () => {
  afterEach(() => localStorage.clear());

  function setup(boost: ReputationBoost | undefined) {
    const fixture = TestBed.createComponent(BoostTagComponent);
    fixture.componentRef.setInput('boost', boost);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('writes what the reputation was multiplied by', () => {
    const element = setup({ multiplier: 15, streak: 1, tierUp: false });

    expect(element.textContent!.trim()).toBe('×1.5');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });

  it('writes nothing when it was not multiplied', () => {
    expect(setup(undefined).textContent!.trim()).toBe('');
    expect(setup({ multiplier: 10, streak: 0, tierUp: false }).textContent!.trim()).toBe('');
  });
});
