import type { ComponentProps } from 'react';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import { cn } from '@cockpit-app/shared-utils';
import { formatTime } from './narratorTime';

interface NarratorControlsProps {
  /** The recording shown: the one playing or paused, else the first. */
  index: number;
  count: number;
  /** Whether any recording has been started yet. */
  started: boolean;
  playing: boolean;
  /** Seconds played of the shown recording. */
  position: number;
  /** Its length in seconds; null when unknown. */
  duration: number | null;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onReplay: () => void;
}

/** The progress of the shown recording and the buttons that drive the player. */
export function NarratorControls({
  index,
  count,
  started,
  playing,
  position,
  duration,
  onToggle,
  onPrevious,
  onNext,
  onReplay,
}: NarratorControlsProps) {
  const progress =
    duration && duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        className="h-2 overflow-hidden rounded-full bg-[#d8cfbf]"
      >
        <div
          className="h-full rounded-full bg-[#2b231a]"
          style={{ width: `${progress}%` }}
        />
      </div>
      <p className="tabular-nums">
        {formatTime(position)}
        {duration !== null && ` of ${formatTime(duration)}`}
      </p>
      <div className="flex items-center justify-center gap-5 py-1">
        <IconButton
          label="Previous"
          disabled={!started || index === 0}
          onClick={onPrevious}
        >
          <SkipBack aria-hidden className="size-7" />
        </IconButton>
        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={count === 0}
          onClick={onToggle}
          className="flex size-20 items-center justify-center rounded-full bg-[#6d2130] text-[#f6efdf] shadow-[0_4px_10px_#0004] outline-none focus-visible:ring-4 focus-visible:ring-[#6d2130]/40 active:translate-y-px disabled:opacity-50"
        >
          {playing ? (
            <Pause aria-hidden className="size-9 fill-current" />
          ) : (
            <Play aria-hidden className="ml-1 size-9 fill-current" />
          )}
        </button>
        <IconButton label="Replay" disabled={count === 0} onClick={onReplay}>
          <RotateCcw aria-hidden className="size-7" />
        </IconButton>
        <IconButton label="Next" disabled={index >= count - 1} onClick={onNext}>
          <SkipForward aria-hidden className="size-7" />
        </IconButton>
      </div>
    </div>
  );
}

interface IconButtonProps extends ComponentProps<'button'> {
  label: string;
}

/** A bare icon on the paper, big enough for a thumb. */
export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full text-[#2b231a] outline-none hover:bg-[#2b231a]/10 focus-visible:ring-4 focus-visible:ring-[#6d2130]/40 disabled:opacity-35',
        className,
      )}
      {...props}
    />
  );
}
