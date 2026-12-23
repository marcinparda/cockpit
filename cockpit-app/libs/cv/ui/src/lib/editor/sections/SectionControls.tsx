import { useId, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Label, Textarea } from '@cockpit-app/shared-react-ui';
import {
  TOUCH_BUTTON_CLASS,
  TOUCH_DEFAULT_CLASS,
  TOUCH_ICON_CLASS,
} from '../../touch';

/** Border + background of one entry in a section list. */
export const ITEM_CARD_CLASS = 'border-border bg-card rounded-lg border';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'email';
  /** Renders a textarea with this many rows instead of an input. */
  rows?: number;
  /** Shown at the end of the label row, e.g. a remove button. */
  labelAction?: ReactNode;
}

/** Labelled input or textarea; the label is tied to the control. */
export function TextField({
  label,
  value,
  onChange,
  type = 'text',
  rows,
  labelAction,
}: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-8 items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {labelAction}
      </div>
      {rows ? (
        <Textarea
          id={id}
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <Input
          id={id}
          type={type}
          className={TOUCH_DEFAULT_CLASS}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

interface PointsFieldProps {
  points: string[];
  onChange: (points: string[]) => void;
}

/** "Description Points" list: one textarea per bullet, add and remove. */
export function PointsField({ points, onChange }: PointsFieldProps) {
  function updatePoint(index: number, value: string) {
    const next = [...points];
    next[index] = value;
    onChange(next);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">Description Points</legend>
      {points.map((point, index) => (
        <div key={index} className="flex gap-2">
          <Textarea
            aria-label={`Point ${index + 1}`}
            value={point}
            rows={2}
            onChange={(e) => updatePoint(index, e.target.value)}
          />
          <RemoveButton
            label={`Remove point ${index + 1}`}
            onClick={() => onChange(points.filter((_, i) => i !== index))}
          />
        </div>
      ))}
      <Button
        variant="link"
        size="sm"
        className={`px-0 ${TOUCH_BUTTON_CLASS}`}
        onClick={() => onChange([...points, ''])}
      >
        + Add point
      </Button>
    </fieldset>
  );
}

interface RemoveButtonProps {
  label: string;
  onClick: () => void;
}

export function RemoveButton({ label, onClick }: RemoveButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={onClick}
      className={`text-destructive hover:text-destructive shrink-0 ${TOUCH_ICON_CLASS}`}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}

interface AddButtonProps {
  children: ReactNode;
  onClick: () => void;
}

export function AddButton({ children, onClick }: AddButtonProps) {
  return (
    <Button variant="outline" onClick={onClick} className={TOUCH_DEFAULT_CLASS}>
      <Plus aria-hidden />
      {children}
    </Button>
  );
}
