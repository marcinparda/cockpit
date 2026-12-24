import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus, Archive } from 'lucide-react';
import { Button } from '@cockpit-app/shared-react-ui';
import type { Preset } from '@cockpit-app/cv-util';
import { TOUCH_BUTTON_CLASS, TOUCH_ROW_CLASS } from '../touch';

export interface PresetDropdownProps {
  presets: Preset[];
  selectedPresetId: string;
  isDirty: boolean;
  onSelect: (id: string) => void;
  onCreateNew: () => void;
  onArchive: (id: string) => void;
}

const BASE_PRESET_ID = 'base';
const BASE_PRESET_LABEL = 'Base';

function DirtyDot() {
  return (
    <span
      className="inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full bg-amber-500"
      title="Unsaved changes"
      aria-label="Unsaved changes"
    />
  );
}

export function PresetDropdown({
  presets,
  selectedPresetId,
  isDirty,
  onSelect,
  onCreateNew,
  onArchive,
}: PresetDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  function getSelectedLabel(): string {
    if (selectedPresetId === BASE_PRESET_ID) {
      return BASE_PRESET_LABEL;
    }
    return (
      presets.find((p) => p.id === selectedPresetId)?.label ?? selectedPresetId
    );
  }

  function handleSelect(id: string) {
    onSelect(id);
    setIsOpen(false);
  }

  function handleArchive(event: React.MouseEvent, id: string) {
    event.stopPropagation();
    onArchive(id);
  }

  const allOptions: Array<{ id: string; label: string; isBase: boolean }> = [
    { id: BASE_PRESET_ID, label: BASE_PRESET_LABEL, isBase: true },
    ...presets.map((p) => ({ id: p.id, label: p.label, isBase: false })),
  ];

  return (
    <div ref={containerRef} className="relative">
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`min-w-[160px] justify-between ${TOUCH_BUTTON_CLASS}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-1.5 truncate">
          {getSelectedLabel()}
          {isDirty && <DirtyDot />}
        </span>
        <ChevronDown
          aria-hidden
          className={`text-muted-foreground transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
        />
      </Button>

      {isOpen && (
        <div className="border-border bg-popover text-popover-foreground absolute left-0 z-50 mt-1 min-w-[200px] rounded-md border py-1 shadow-lg">
          <div role="listbox" aria-label="Select preset">
            {allOptions.map((option) => {
              const isSelected = option.id === selectedPresetId;
              const isHovered = hoveredId === option.id;

              return (
                <div
                  key={option.id}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={0}
                  onClick={() => handleSelect(option.id)}
                  onKeyDown={(event) => {
                    // Keys on the Archive button bubble here: they belong to the button.
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      handleSelect(option.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredId(option.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm transition-colors ${TOUCH_ROW_CLASS} ${
                    isSelected
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-accent/50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="truncate font-medium">{option.label}</span>
                    {isSelected && isDirty && <DirtyDot />}
                  </span>

                  {!option.isBase && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => handleArchive(e, option.id)}
                      title={`Archive "${option.label}"`}
                      // No hover on a touch screen: below md the button is always shown;
                      // from md up it appears on hover or keyboard focus.
                      className={`size-11 focus-visible:opacity-100 md:size-6 ${isHovered ? 'opacity-100' : 'md:opacity-0'}`}
                      aria-label={`Archive ${option.label}`}
                    >
                      <Archive aria-hidden className="size-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border-border mx-2 my-1 border-t" />

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onCreateNew();
              setIsOpen(false);
            }}
            className={`w-full justify-start rounded-none px-3 ${TOUCH_BUTTON_CLASS}`}
          >
            <Plus aria-hidden />
            New Preset
          </Button>
        </div>
      )}
    </div>
  );
}
