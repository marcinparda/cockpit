import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { toggleTheme } from './theme';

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

/**
 * Sun/moon button switching light and dark. It mirrors Shared UI's `ThemeToggle` in look and
 * label but keeps no React state: the icon follows the `dark` variant in CSS, so the prerendered
 * HTML matches whatever theme the page opens in, and nothing is saved until the visitor clicks.
 */
function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle dark mode"
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-700 transition-all outline-none hover:bg-gray-200 focus-visible:ring-[3px] focus-visible:ring-blue-300 md:size-9 dark:text-gray-300 dark:hover:bg-gray-800 dark:focus-visible:ring-blue-800"
    >
      <Moon aria-hidden className="size-4 dark:hidden" />
      <Sun aria-hidden className="hidden size-4 dark:block" />
    </button>
  );
}

export interface SiteLayoutProps {
  /** The current path: the nav highlights the section it starts with. */
  pathname: string;
  children: ReactNode;
}

/** The frame of every page: site title with the theme toggle, section nav, content and footer. */
export function SiteLayout({ pathname, children }: SiteLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between">
      <div className="flex">
        <div className="mx-auto min-w-0 grow px-8 pt-10 sm:max-w-2xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl">
          <header className="font-comfortaa flex items-center justify-between pb-8 text-4xl font-bold md:pb-12 md:text-5xl">
            parda.me
            <ThemeToggle />
          </header>
          <div className="flex flex-col md:flex-row">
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
        </div>
      </footer>
    </div>
  );
}
