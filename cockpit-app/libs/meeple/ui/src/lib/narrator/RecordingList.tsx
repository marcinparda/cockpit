import type { ReactNode } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pencil, Trash2 } from 'lucide-react';
import { cn } from '@cockpit-app/shared-utils';
import type { NarratorAccess } from '../NarratorGameView';
import { IconButton } from './NarratorControls';
import { formatTime } from './narratorTime';

export interface NarratorRecordingItem {
  id: string;
  name: string;
  /** Seconds; null when the length is unknown. */
  durationSeconds: number | null;
}

interface RecordingListProps {
  recordings: NarratorRecordingItem[];
  /** The recording shown in the player. */
  current: number;
  access: NarratorAccess;
  /** True while a change is under way: nothing can be moved or deleted meanwhile. */
  busy: boolean;
  /** Index of the recording being renamed, which shows `renameForm` in its place. */
  renaming: number | null;
  renameForm: ReactNode;
  onPlay: (index: number) => void;
  onRename: (index: number) => void;
  onReorder: (ids: string[]) => void;
  onDelete: (index: number) => void;
}

/** The game's recordings: tap one to play it; with the rights, drag to reorder, rename and delete. */
export function RecordingList({
  recordings,
  current,
  access,
  busy,
  renaming,
  renameForm,
  onPlay,
  onRename,
  onReorder,
  onDelete,
}: RecordingListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = recordings.map((r) => r.id);

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onReorder(
      arrayMove(
        ids,
        ids.indexOf(String(active.id)),
        ids.indexOf(String(over.id)),
      ),
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="flex flex-col border-t border-dashed border-[#b7a98c] pt-2">
          {recordings.map((recording, index) => (
            <Row
              key={recording.id}
              recording={recording}
              playing={index === current}
              movable={access.update}
              locked={busy || recordings.length < 2}
            >
              {renaming === index ? (
                renameForm
              ) : (
                <>
                  <button
                    type="button"
                    aria-current={index === current ? 'true' : undefined}
                    onClick={() => onPlay(index)}
                    className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-md px-1 text-left text-lg outline-none focus-visible:ring-4 focus-visible:ring-[#6d2130]/40"
                  >
                    <span className="truncate">{recording.name}</span>
                    {recording.durationSeconds !== null && (
                      <span className="shrink-0 tabular-nums">
                        {formatTime(recording.durationSeconds)}
                      </span>
                    )}
                  </button>
                  {access.update && (
                    <IconButton
                      label={`Rename ${recording.name}`}
                      disabled={busy}
                      onClick={() => onRename(index)}
                    >
                      <Pencil aria-hidden className="size-5" />
                    </IconButton>
                  )}
                  {access.delete && (
                    <IconButton
                      label={`Delete ${recording.name}`}
                      disabled={busy}
                      className="text-[#6d2130]"
                      onClick={() => {
                        if (window.confirm(`Delete "${recording.name}"?`))
                          onDelete(index);
                      }}
                    >
                      <Trash2 aria-hidden className="size-5" />
                    </IconButton>
                  )}
                </>
              )}
            </Row>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

interface RowProps {
  recording: NarratorRecordingItem;
  playing: boolean;
  /** Shows the grip that drags the row. */
  movable: boolean;
  /** Keeps the row where it is for now. */
  locked: boolean;
  children: ReactNode;
}

function Row({ recording, playing, movable, locked, children }: RowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: recording.id, disabled: !movable || locked });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-center gap-1',
        playing && 'font-bold text-[#6d2130]',
        isDragging && 'relative z-10 rounded-md bg-[#efe5d0] shadow-md',
      )}
    >
      {movable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          aria-label={`Move ${recording.name}`}
          disabled={locked}
          {...attributes}
          {...listeners}
          className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-[#7a6c55] outline-none focus-visible:ring-4 focus-visible:ring-[#6d2130]/40 active:cursor-grabbing disabled:cursor-default disabled:opacity-40"
        >
          <GripVertical aria-hidden className="size-5" />
        </button>
      )}
      {children}
    </li>
  );
}
