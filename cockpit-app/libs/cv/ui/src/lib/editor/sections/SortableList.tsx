import { Fragment, type ReactNode } from 'react';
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
import { GripVertical } from 'lucide-react';
import { cn } from '@cockpit-app/shared-utils';
import { TOUCH_ROW_CLASS } from '../../touch';
import { ITEM_CARD_CLASS } from './SectionControls';

interface SortableListProps<T> {
  /** Prefix of each item's drag id, e.g. `skill` → `skill-0`. */
  idPrefix: string;
  items: T[];
  onReorder: (items: T[]) => void;
  renderItem: (item: T, index: number, id: string) => ReactNode;
}

/** Drag-to-reorder list (pointer and keyboard). */
export function SortableList<T>({
  idPrefix,
  items,
  onReorder,
  renderItem,
}: SortableListProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = items.map((_, i) => `${idPrefix}-${i}`);

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onReorder(
      arrayMove(
        items,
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
        {items.map((item, index) => (
          <Fragment key={ids[index]}>
            {renderItem(item, index, ids[index])}
          </Fragment>
        ))}
      </SortableContext>
    </DndContext>
  );
}

interface SortableItemProps {
  id: string;
  /** Extra classes for the card, e.g. padding and alignment. */
  className: string;
  children: ReactNode;
}

/** Card with a drag grip on the left; render inside `SortableList`. */
export function SortableItem({ id, className, children }: SortableItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(ITEM_CARD_CLASS, 'flex gap-2', className)}
    >
      <button
        type="button"
        aria-label="Drag to reorder"
        {...attributes}
        {...listeners}
        className={`text-muted-foreground hover:text-foreground flex min-w-11 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing md:min-w-0 ${TOUCH_ROW_CLASS}`}
      >
        <GripVertical aria-hidden className="h-5 w-5" />
      </button>
      {children}
    </div>
  );
}
