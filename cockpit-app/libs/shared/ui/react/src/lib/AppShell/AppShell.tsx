import type { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Gauge } from 'lucide-react';
import { cn, environments } from '@cockpit-app/shared-utils';
import { ThemeToggle } from '../ThemeToggle/ThemeToggle';

export interface AppShellNavItem {
  /** Router target of the item. */
  to: string;
  label: string;
  icon: ReactNode;
}

export interface AppShellProps {
  appName: string;
  /** Omit for an App with a single screen: no nav is rendered (and no router is needed). */
  navItems?: AppShellNavItem[];
  /** Right side of the header, e.g. the user menu. */
  userArea?: ReactNode;
  /** Right side of the header, App-specific actions. */
  actions?: ReactNode;
  /**
   * Content takes exactly the viewport height below the header instead of
   * growing the page, for screens with their own scroll areas (e.g. editors).
   */
  fillViewport?: boolean;
  children: ReactNode;
}

interface NavItemLinkProps {
  item: AppShellNavItem;
  className: string;
}

function NavItemLink({
  item: { to, label, icon },
  className,
}: NavItemLinkProps) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `${className} transition-colors ${
          isActive
            ? 'text-primary'
            : 'text-muted-foreground hover:text-foreground'
        }`
      }
    >
      {icon}
      <span>{label}</span>
    </NavLink>
  );
}

export function AppShell({
  appName,
  navItems = [],
  userArea,
  actions,
  fillViewport = false,
  children,
}: AppShellProps) {
  const hasNav = navItems.length > 0;

  return (
    <div
      className={cn(
        fillViewport ? 'flex h-dvh flex-col' : 'min-h-screen',
        hasNav && 'pb-16 md:pb-0',
      )}
    >
      <header className="border-border bg-background border-b print:hidden">
        <div className="mx-auto flex w-full max-w-[1920px] items-center gap-2 px-4 py-2">
          <a
            href={environments.cockpitUrl}
            className="flex min-h-11 items-center gap-2 font-semibold md:min-h-0"
          >
            <Gauge className="text-primary h-5 w-5" aria-hidden />
            <span>Cockpit</span>
          </a>
          <span className="text-muted-foreground min-w-0 truncate text-sm">
            {appName}
          </span>
          {hasNav && (
            <nav
              aria-label={`${appName} navigation`}
              className="ml-4 hidden items-center gap-2 md:flex"
            >
              {navItems.map((item) => (
                <NavItemLink
                  key={item.to}
                  item={item}
                  className="flex items-center gap-2 rounded-md px-3 py-2 text-sm"
                />
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {userArea}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <div
        className={cn(
          'mx-auto w-full max-w-[1920px]',
          fillViewport && 'flex min-h-0 flex-1 flex-col',
        )}
      >
        {children}
      </div>
      {hasNav && (
        <nav
          aria-label={`${appName} bottom navigation`}
          className="border-border bg-background fixed right-0 bottom-0 left-0 z-50 flex w-full border-t md:hidden"
        >
          {navItems.map((item) => (
            <NavItemLink
              key={item.to}
              item={item}
              className="flex flex-1 flex-col items-center justify-center py-2 text-xs"
            />
          ))}
        </nav>
      )}
    </div>
  );
}
