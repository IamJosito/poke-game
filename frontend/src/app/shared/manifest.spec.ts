import { existsSync, readFileSync } from 'node:fs';

describe('web app manifest', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));

  it('opens the installed game without the bars of the browser', () => {
    expect(manifest).toMatchSnapshot();
  });

  it('is linked from the page, with every icon in place', () => {
    const page = readFileSync('src/index.html', 'utf8');
    const touchIcon = 'assets/icons/apple-touch-icon.png';

    expect(page).toContain('href="manifest.webmanifest"');
    expect(page).toContain(`href="${touchIcon}"`);
    for (const src of [...manifest.icons.map((icon: { src: string }) => icon.src), touchIcon]) {
      expect(existsSync(`public/${src}`), src).toBe(true);
    }
  });
});
