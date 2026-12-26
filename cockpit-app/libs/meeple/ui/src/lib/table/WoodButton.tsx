import type { ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@cockpit-app/shared-utils';
import { woodClass } from './woodStyles';

/** A wooden button lying on the mat. */
export function WoodButton({
  className,
  type = 'button',
  ...props
}: ComponentProps<'button'>) {
  return <button type={type} className={cn(woodClass, className)} {...props} />;
}

/** A wooden button that goes to another screen of Meeple. */
export function WoodLink({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cn(woodClass, className)} {...props} />;
}

/** A wooden button that leaves Meeple for another page. */
export function WoodAnchor({
  className,
  children,
  ...props
}: ComponentProps<'a'>) {
  return (
    <a className={cn(woodClass, className)} {...props}>
      {children}
    </a>
  );
}
