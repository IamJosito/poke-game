import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { snapshotHtml } from '../../testing/html';
import { EmptyStateComponent } from './empty-state';

@Component({
  template: `<app-empty-state heading="Empty Box" message="Catch your first Pokémon." [row]="row()">
    <span emptyIcon>★</span>
    <a emptyAction class="card-button" href="/minigames">Catch one</a>
  </app-empty-state>`,
  imports: [EmptyStateComponent],
})
class HostComponent {
  readonly row = signal(false);
}

describe('EmptyStateComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const state = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-empty-state]',
    )!;
    return { fixture, state };
  }

  it('shows an icon, a title, a sentence and the main action, in that order, on a card', async () => {
    const { state } = await setup();

    expect(state.classList).toContain('trainer-card');
    expect(
      [...state.querySelectorAll('span, p, a')].map((node) => node.textContent!.trim()),
    ).toEqual(['★', 'Empty Box', 'Catch your first Pokémon.', 'Catch one']);
    expect(state.classList).not.toContain('sm:flex-row');
    expect(snapshotHtml(state)).toMatchSnapshot();
  });

  it('lays itself out in one line from sm when asked to', async () => {
    const { fixture, state } = await setup();

    fixture.componentInstance.row.set(true);
    await fixture.whenStable();

    expect(state.classList).toContain('sm:flex-row');
    expect(state.classList).toContain('sm:text-left');
  });
});
