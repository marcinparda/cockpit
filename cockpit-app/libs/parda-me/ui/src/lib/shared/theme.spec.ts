import { applyThemeChoice, readThemeChoice } from './theme';

describe('theme', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('shouldReadAnythingButLightOrDarkAsSystem', () => {
    localStorage.setItem('theme', 'purple');

    expect(readThemeChoice()).toBe('system');
  });

  it('shouldFallBackToSystemWhenStorageThrows', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(readThemeChoice()).toBe('system');
  });

  it('shouldStillSetTheAttributeWhenStorageThrows', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    applyThemeChoice('dark');

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});
