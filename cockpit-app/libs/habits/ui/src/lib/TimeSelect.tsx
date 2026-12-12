import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@cockpit-app/shared-react-ui';

interface TimeSelectProps {
  /** 24h "HH:MM", or null when no time is set. */
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Minutes between minute options. Defaults to 5. */
  minuteStep?: number;
  'data-testid'?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

const HOURS = Array.from({ length: 24 }, (_, h) => pad(h));

/** 24h time picker made of an hour select and a minute select. */
export function TimeSelect({
  value,
  onChange,
  disabled = false,
  minuteStep = 5,
  'data-testid': testId,
}: TimeSelectProps) {
  const [hour, minute] = value ? value.split(':') : [undefined, undefined];

  const minutes = Array.from({ length: Math.ceil(60 / minuteStep) }, (_, i) =>
    pad(i * minuteStep),
  );
  // Keep an off-step stored minute selectable so it is never silently changed.
  if (minute && !minutes.includes(minute)) {
    minutes.push(minute);
    minutes.sort();
  }

  return (
    <div
      role="group"
      aria-label="Reminder time"
      data-testid={testId}
      className="flex items-center gap-2"
    >
      <Select
        value={hour ?? ''}
        disabled={disabled}
        onValueChange={(h) => onChange(`${h}:${minute ?? '00'}`)}
      >
        <SelectTrigger aria-label="Reminder hour" className="w-20">
          <SelectValue placeholder="--" />
        </SelectTrigger>
        <SelectContent>
          {HOURS.map((h) => (
            <SelectItem key={h} value={h}>
              {h}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span aria-hidden="true">:</span>
      <Select
        value={minute ?? ''}
        disabled={disabled || !hour}
        onValueChange={(m) => onChange(`${hour}:${m}`)}
      >
        <SelectTrigger aria-label="Reminder minute" className="w-20">
          <SelectValue placeholder="--" />
        </SelectTrigger>
        <SelectContent>
          {minutes.map((m) => (
            <SelectItem key={m} value={m}>
              {m}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
