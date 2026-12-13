import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { applyThemeChoice, readThemeChoice } from './theme';
import type { ThemeChoice } from './theme';

const NAV_LINKS = [
  { href: '/about', text: 'About' },
  { href: '/blog', text: 'Blog' },
  { href: '/newsletter', text: 'News' },
  { href: '/work', text: 'Work' },
];

interface NavigationProps {
  pathname: string;
}

function Navigation({ pathname }: NavigationProps) {
  return (
    <nav className="inline-flex gap-3 pb-8 md:flex-col md:pr-12 md:pb-0">
      {NAV_LINKS.map(({ href, text }) => {
        const isCurrent = pathname.startsWith(href);
        return (
          <div key={href} className="relative px-4 py-2">
            <a
              href={href}
              aria-current={isCurrent ? 'page' : undefined}
              className={`${isCurrent ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'} hover:text-gray-900 dark:hover:text-gray-100`}
            >
              <span className="text-2xl">{text}</span>
            </a>
            {isCurrent && (
              <div className="absolute bottom-0 left-0 -z-10 h-full w-full rounded-md bg-blue-100 dark:bg-blue-900" />
            )}
          </div>
        );
      })}
    </nav>
  );
}

const THEME_OPTIONS: { choice: ThemeChoice; text: string }[] = [
  { choice: 'light', text: 'Light' },
  { choice: 'dark', text: 'Dark' },
  { choice: 'system', text: 'System' },
];

/** Light, dark or follow-the-system; the choice is saved and wins over the system setting. */
function ThemeToggle() {
  // `system` on the server and on first render, so hydration matches the prerendered HTML.
  const [choice, setChoice] = useState<ThemeChoice>('system');
  useEffect(() => setChoice(readThemeChoice()), []);

  function pick(next: ThemeChoice) {
    setChoice(next);
    applyThemeChoice(next);
  }

  return (
    <div role="group" aria-label="Theme" className="flex justify-center gap-3">
      {THEME_OPTIONS.map(({ choice: option, text }) => (
        <button
          key={option}
          type="button"
          aria-pressed={choice === option}
          onClick={() => pick(option)}
          className={`${choice === option ? 'font-bold text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'} cursor-pointer hover:text-gray-900 dark:hover:text-gray-100`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export interface SiteLayoutProps {
  /** The current path: the nav highlights the section it starts with. */
  pathname: string;
  children: ReactNode;
}

/** The frame of every page: site title, section nav, content and footer. */
export function SiteLayout({ pathname, children }: SiteLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between">
      <div className="flex">
        <div className="mx-auto grow px-8 pt-10 sm:max-w-2xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl">
          <header className="font-comfortaa hidden pb-12 text-5xl font-bold md:block">
            parda.me
          </header>
          <div className="flex flex-col md:flex-row">
            <header className="font-comfortaa pb-8 text-4xl font-bold md:hidden">
              parda.me
            </header>
            <Navigation pathname={pathname} />
            <main className="grow">{children}</main>
          </div>
        </div>
      </div>
      <footer className="border-t py-4 text-sm">
        <div className="mx-auto px-8 text-center sm:max-w-2xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl">
          <span>
            Made with love (and Astro{' '}
            <span role="img" aria-label="rocket">
              🚀
            </span>
            )
          </span>
          <ThemeToggle />
        </div>
      </footer>
    </div>
  );
}
