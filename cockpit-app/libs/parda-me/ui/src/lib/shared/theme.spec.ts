import { toggleTheme } from './theme';

function preferDark(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({ matches } as MediaQueryList),
  );
}

describe('theme', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('shouldSwitchALightSystemToDarkAndSaveIt', () => {
    preferDark(false);

    toggleTheme();

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('shouldSwitchADarkSystemToLightAndSaveIt', () => {
    preferDark(true);

    toggleTheme();

    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('shouldFlipThePickedThemeOverTheSystemSetting', () => {
    preferDark(false);
    document.documentElement.setAttribute('data-theme', 'dark');

    toggleTheme();

    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('shouldStillSetTheAttributeWhenStorageThrows', () => {
    preferDark(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    toggleTheme();

    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});
