import { APP_VERSION } from './version';

describe('APP_VERSION', () => {
  it('is a semantic version', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
