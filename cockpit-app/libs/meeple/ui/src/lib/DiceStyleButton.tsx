import { DIE_STYLES, type DieStyle } from './diceShared';
import { woodClass } from './table/woodStyles';

interface DiceStyleButtonProps {
  value: DieStyle;
  onChange: (style: DieStyle) => void;
}

/** One big wooden button in three parts, one per dice style; the active part is lit. */
export function DiceStyleButton({ value, onChange }: DiceStyleButtonProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Dice style"
      className={`${woodClass} flex overflow-hidden p-0`}
    >
      {DIE_STYLES.map(({ id, label }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(id)}
            className={`focus-visible:ring-wine min-h-12 flex-1 px-2 font-bold outline-none focus-visible:ring-4 focus-visible:ring-inset ${active ? 'bg-paper text-ink shadow-inner' : 'bg-transparent'}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
