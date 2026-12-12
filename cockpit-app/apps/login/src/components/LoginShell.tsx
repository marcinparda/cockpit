import { ThemeToggle } from '@cockpit-app/shared-react-ui';
import { cn } from '@cockpit-app/shared-utils';

/** The Login App's page frame: theme toggle, bordered card and background image. */
export function LoginShell({
  className,
  children,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'relative flex h-screen items-center justify-center',
        className,
      )}
      {...props}
    >
      <div className="absolute top-4 left-4 z-10">
        <ThemeToggle />
      </div>
      <div className="flex h-full w-full">
        <div className="flex w-full items-center justify-center lg:w-1/2">
          <div className="outline-border/40 outline-offset-0.5 dark:outline-border/80 relative flex w-full max-w-sm flex-col items-center p-8 outline-0 sm:outline-2">
            {/* Decorative border lines */}
            <div className="absolute inset-x-0 top-0 w-[calc(100%+4rem)] -translate-x-8 border-t max-sm:hidden" />
            <div className="absolute inset-x-0 bottom-0 w-[calc(100%+4rem)] -translate-x-8 border-b max-sm:hidden" />
            <div className="absolute inset-y-0 left-0 h-[calc(100%+4rem)] -translate-y-8 border-s max-sm:hidden" />
            <div className="absolute inset-y-0 right-0 h-[calc(100%+4rem)] -translate-y-8 border-e max-sm:hidden" />
            <div className="absolute inset-x-0 -top-1 w-[calc(100%+3rem)] -translate-x-6 border-t max-sm:hidden" />
            <div className="absolute inset-x-0 -bottom-1 w-[calc(100%+3rem)] -translate-x-6 border-b max-sm:hidden" />
            <div className="absolute inset-y-0 -left-1 h-[calc(100%+3rem)] -translate-y-6 border-s max-sm:hidden" />
            <div className="absolute inset-y-0 -right-1 h-[calc(100%+3rem)] -translate-y-6 border-e max-sm:hidden" />

            {children}
          </div>
        </div>

        <div className="bg-muted relative hidden w-1/2 border-l lg:block">
          <img
            alt=""
            className="absolute inset-0 size-full object-cover dark:grayscale"
            src="/login-bg.png"
          />
        </div>
      </div>
    </div>
  );
}
