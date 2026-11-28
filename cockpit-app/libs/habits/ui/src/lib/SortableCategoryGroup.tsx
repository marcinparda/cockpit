import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { SectionHeading } from './SectionHeading';
import { SortableHabitRow, type SortableHabit } from './SortableHabitRow';

interface SortableCategoryGroupProps<T extends SortableHabit> {
  categoryName: string;
  habits: T[];
  onView: (habit: T) => void;
  onEdit: (habit: T) => void;
  onArchive: (habit: T) => void;
  onReorder: (id: string, newSortOrder: number) => void;
}

export function SortableCategoryGroup<T extends SortableHabit>({
  categoryName,
  habits,
  onView,
  onEdit,
  onArchive,
  onReorder,
}: SortableCategoryGroupProps<T>) {
  const sensors = useSensors(useSensor(PointerSensor));

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = habits.findIndex((h) => h.id === active.id);
    const newIndex = habits.findIndex((h) => h.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    // Re-compute sort_order for affected items
    const reordered = [...habits];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    // Report every habit whose position changed, with its new index
    reordered.forEach((habit, index) => {
      if (habit.sort_order !== index) {
        onReorder(habit.id, index);
      }
    });
  }

  return (
    <section aria-label={categoryName}>
      <SectionHeading variant="group" className="mb-2 px-1">
        {categoryName}
      </SectionHeading>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={habits.map((h) => h.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-2">
            {habits.map((habit) => (
              <SortableHabitRow
                key={habit.id}
                habit={habit}
                onView={onView}
                onEdit={onEdit}
                onArchive={onArchive}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </section>
  );
}
