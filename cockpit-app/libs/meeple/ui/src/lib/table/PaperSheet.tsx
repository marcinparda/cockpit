import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import { WoodLink } from './WoodButton';

interface PaperSheetProps {
  /** The sheet's heading; leave it out when the screen draws its own. */
  title?: string;
  children: ReactNode;
}

/** A sheet of paper lying on the mat, for a screen with forms or lists. */
export function PaperSheet({ title, children }: PaperSheetProps) {
  return (
    <section className="bg-paper text-ink shadow-paper-sheet flex flex-col gap-4 rounded-[5px] px-4 pt-5 pb-4">
      {title && (
        <h1 className="text-wine font-serif text-3xl leading-none font-bold">
          {title}
        </h1>
      )}
      {children}
    </section>
  );
}

/** The wooden tab that goes back to the table (the home screen). */
export function TableTab() {
  return (
    <WoodLink to="/" className="self-start pr-4 pl-2">
      <ChevronLeft aria-hidden className="size-5" /> Table
    </WoodLink>
  );
}
