import type { HTMLAttributes } from 'react';
import { cn } from '@cockpit-app/shared-utils';

type SectionHeadingVariant = 'section' | 'subsection' | 'group';

const VARIANT_CLASSES: Record<SectionHeadingVariant, string> = {
  /** A card or page section, e.g. "Weekly Progress". */
  section: 'text-lg font-semibold',
  /** A block inside a section or sheet, e.g. "Recent entries". */
  subsection: 'text-sm font-semibold',
  /** A small caps label above a list of grouped rows, e.g. a category name. */
  group: 'text-sm font-semibold uppercase tracking-wide text-muted-foreground',
};

interface SectionHeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  variant?: SectionHeadingVariant;
  /** Heading level; defaults to `h2`, the level below `PageHeader`. */
  as?: 'h2' | 'h3';
}

/** Heading below the page title. Callers add spacing via `className`. */
export function SectionHeading({
  variant = 'section',
  as: Heading = 'h2',
  className,
  ...props
}: SectionHeadingProps) {
  return (
    <Heading className={cn(VARIANT_CLASSES[variant], className)} {...props} />
  );
}
