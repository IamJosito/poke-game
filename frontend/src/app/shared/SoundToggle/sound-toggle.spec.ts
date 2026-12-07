import { TestBed } from '@angular/core/testing';
import { SoundService } from '../../sound/sound.service';
import { snapshotHtml } from '../../testing/html';
import { SoundToggleComponent } from './sound-toggle';

describe('SoundToggleComponent', () => {
  afterEach(() => localStorage.clear());

  it('mutes and unmutes every sound', async () => {
    const fixture = TestBed.createComponent(SoundToggleComponent);
    const sound = TestBed.inject(SoundService);
    const play = vi.spyOn(sound, 'play');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector('button')!;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(snapshotHtml(element)).toMatchSnapshot();

    button.click();
    await fixture.whenStable();
    expect(sound.settings().muted).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Turn sound on');

    button.click();
    await fixture.whenStable();
    expect(sound.settings().muted).toBe(false);
    expect(play).toHaveBeenCalledWith('select');
  });

  it('shows its label when it is an option of the menu', async () => {
    const fixture = TestBed.createComponent(SoundToggleComponent);
    fixture.componentRef.setInput('item', true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('button')?.classList).toContain('sidebar-item');
    expect(element.textContent?.trim()).toBe('Mute sound');
    expect(snapshotHtml(element)).toMatchSnapshot();
  });
});
