import { TestBed } from '@angular/core/testing';
import { PatchNotesService } from '../../PatchNotes/patch-notes.service';
import { snapshotHtml } from '../../testing/html';
import { APP_VERSION } from '../../version';
import {
  AUTHOR_GITHUB_URL,
  AUTHOR_INSTAGRAM_URL,
  FooterInfoComponent,
  PROJECT_URL,
} from './footer-info';

describe('FooterInfoComponent', () => {
  async function setup() {
    const fixture = TestBed.createComponent(FooterInfoComponent);
    await fixture.whenStable();
    return { element: fixture.nativeElement as HTMLElement };
  }

  it('links to the project, to the author on GitHub and on Instagram, in new tabs', async () => {
    const { element } = await setup();
    const links = [...element.querySelectorAll('a')];

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      PROJECT_URL,
      AUTHOR_GITHUB_URL,
      AUTHOR_INSTAGRAM_URL,
    ]);
    expect(AUTHOR_INSTAGRAM_URL).toContain('i.am.josito');
    for (const link of links) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('shows the version and opens the patch notes', async () => {
    const { element } = await setup();
    const service = TestBed.inject(PatchNotesService);

    expect(element.querySelector('[data-version]')?.textContent?.trim()).toBe(`v${APP_VERSION}`);
    element.querySelector<HTMLButtonElement>('[data-testid="patch-notes-button"]')!.click();

    expect(service.open()).toBe(true);
    expect(service.announced()).toBe(false);
    expect(snapshotHtml(element).replaceAll(APP_VERSION, 'x.y.z')).toMatchSnapshot();
  });
});
