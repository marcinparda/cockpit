import type { ComponentProps, ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@cockpit-app/shared-utils';

type CheckboxInputProps = Omit<ComponentProps<'input'>, 'type' | 'onChange'> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/**
 * A native checkbox drawn as a rounded box with a tick. The input itself is the visible box
 * (`appearance-none`), so it stays the real control for keyboards, screen readers and tests.
 */
export function CheckboxInput({
  checked,
  onCheckedChange,
  className,
  ...props
}: CheckboxInputProps) {
  return (
    <span className="relative inline-flex size-5 shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className={cn(
          'peer border-input bg-background size-5 cursor-pointer appearance-none rounded-md border-2 transition-colors outline-none',
          'checked:border-primary checked:bg-primary',
          'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
      <Check
        aria-hidden="true"
        size={14}
        strokeWidth={3}
        className="text-primary-foreground pointer-events-none absolute inset-0 m-auto opacity-0 transition-opacity peer-checked:opacity-100"
      />
    </span>
  );
}

interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible label; clicking it toggles the box. */
  children: ReactNode;
  className?: string;
}

export function Checkbox({
  checked,
  onCheckedChange,
  children,
  className,
}: CheckboxProps) {
  return (
    <label
      className={cn(
        'text-muted-foreground flex cursor-pointer items-center gap-2 text-sm select-none',
        className,
      )}
    >
      <CheckboxInput checked={checked} onCheckedChange={onCheckedChange} />
      {children}
    </label>
  );
}
