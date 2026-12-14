import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Clock } from 'lucide-react';

import { Button } from '@cockpit-app/shared-react-ui';
import { cn } from '@cockpit-app/shared-utils';

interface ClockTimePickerProps {
  /** 24h "HH:MM", or null when no time is set. */
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Minutes between minute marks on the dial. Defaults to 5. */
  minuteStep?: number;
  'data-testid'?: string;
}

type Mode = 'hour' | 'minute';

const pad = (n: number) => String(n).padStart(2, '0');

const SIZE = 224;
const CENTER = SIZE / 2;
const OUTER = 90;
const INNER = 58;

/** Position on the dial for `index` of `count` marks, clockwise from 12 o'clock. */
function point(index: number, count: number, radius: number) {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  return {
    x: CENTER + radius * Math.cos(angle),
    y: CENTER + radius * Math.sin(angle),
  };
}

interface Mark {
  value: number;
  x: number;
  y: number;
  inner: boolean;
}

function hourMarks(): Mark[] {
  // 00–11 on the inner ring, 12–23 on the outer ring.
  return Array.from({ length: 24 }, (_, h) => {
    const inner = h < 12;
    return { value: h, inner, ...point(h % 12, 12, inner ? INNER : OUTER) };
  });
}

function minuteMarks(step: number): Mark[] {
  const count = Math.ceil(60 / step);
  return Array.from({ length: count }, (_, i) => ({
    value: i * step,
    inner: false,
    ...point(i, count, OUTER),
  }));
}

/** 24h time picker: a trigger opening a clock dial, hours first, then minutes. */
export function ClockTimePicker({
  value,
  onChange,
  disabled = false,
  minuteStep = 5,
  'data-testid': testId,
}: ClockTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('hour');
  // The hour picked in this opening: `value` lags behind it while the parent saves it.
  const [pickedHour, setPickedHour] = useState<number>();

  const [valueHour, minute] = value
    ? value.split(':').map(Number)
    : [undefined, undefined];
  const hour = pickedHour ?? valueHour;

  const marks = mode === 'hour' ? hourMarks() : minuteMarks(minuteStep);
  const selected = mode === 'hour' ? hour : minute;
  // An off-step stored minute has no mark: the hand still points at it.
  const hand =
    selected === undefined
      ? undefined
      : mode === 'hour'
        ? point(selected % 12, 12, selected < 12 ? INNER : OUTER)
        : point(selected, 60, OUTER);

  function handleOpenChange(next: boolean) {
    if (next) {
      setMode('hour');
      setPickedHour(undefined);
    }
    setOpen(next);
  }

  function pick(mark: Mark) {
    if (mode === 'hour') {
      onChange(`${pad(mark.value)}:${pad(minute ?? 0)}`);
      setPickedHour(mark.value);
      setMode('minute');
      return;
    }
    if (hour === undefined) return;
    onChange(`${pad(hour)}:${pad(mark.value)}`);
    setOpen(false);
  }

  const display = value ?? '--:--';

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          data-testid={testId}
          aria-label={`Reminder time, ${value ?? 'not set'}`}
          className="w-28 justify-start gap-2 font-normal tabular-nums"
        >
          <Clock className="size-4 opacity-60" aria-hidden="true" />
          <span className={cn(!value && 'text-muted-foreground')}>
            {display}
          </span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          aria-label="Pick reminder time"
          className="bg-popover text-popover-foreground z-50 flex flex-col items-center gap-3 rounded-lg border p-4 shadow-md outline-none"
        >
          <div className="flex items-center gap-1 text-3xl font-medium tabular-nums">
            <ModeButton
              label="Edit hour"
              active={mode === 'hour'}
              onClick={() => setMode('hour')}
            >
              {hour === undefined ? '--' : pad(hour)}
            </ModeButton>
            <span aria-hidden="true">:</span>
            <ModeButton
              label="Edit minute"
              active={mode === 'minute'}
              disabled={hour === undefined}
              onClick={() => setMode('minute')}
            >
              {minute === undefined ? '--' : pad(minute)}
            </ModeButton>
          </div>
          <div
            role="group"
            aria-label={mode === 'hour' ? 'Hour dial' : 'Minute dial'}
            className="bg-muted relative rounded-full"
            style={{ width: SIZE, height: SIZE }}
          >
            {hand && (
              <svg
                aria-hidden="true"
                className="text-primary pointer-events-none absolute inset-0"
                width={SIZE}
                height={SIZE}
              >
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={hand.x}
                  y2={hand.y}
                  stroke="currentColor"
                  strokeWidth={2}
                />
                <circle cx={CENTER} cy={CENTER} r={3} fill="currentColor" />
              </svg>
            )}
            {marks.map((mark) => {
              const isSelected = mark.value === selected;
              const size = mark.inner ? 28 : 34;
              return (
                <button
                  key={mark.value}
                  type="button"
                  aria-label={`${mode === 'hour' ? 'Hour' : 'Minute'} ${pad(mark.value)}`}
                  aria-pressed={isSelected}
                  onClick={() => pick(mark)}
                  className={cn(
                    'focus-visible:ring-ring absolute flex items-center justify-center rounded-full tabular-nums transition-colors focus-visible:ring-2 focus-visible:outline-none',
                    mark.inner ? 'text-muted-foreground text-xs' : 'text-sm',
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-accent hover:text-accent-foreground',
                  )}
                  style={{
                    width: size,
                    height: size,
                    left: mark.x - size / 2,
                    top: mark.y - size / 2,
                  }}
                >
                  {pad(mark.value)}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface ModeButtonProps {
  label: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ModeButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: ModeButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring rounded-md px-2 py-1 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50',
        active ? 'bg-accent text-accent-foreground' : 'text-muted-foreground',
      )}
    >
      {children}
    </button>
  );
}
