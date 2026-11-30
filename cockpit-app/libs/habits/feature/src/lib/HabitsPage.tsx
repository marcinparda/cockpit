import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Tag } from 'lucide-react';
import {
  Habit,
  useHabitMutations,
  useHabits,
} from '@cockpit-app/habits-data-access';
import {
  Checkbox,
  PageHeader,
  SortableCategoryGroup,
  Spinner,
} from '@cockpit-app/habits-ui';
import { Button } from '@cockpit-app/shared-react-ui';
import { isPendingItem } from '@cockpit-app/shared-react-data-access';
import { HabitCreationSheet } from './HabitCreationSheet';
import { ManageCategoriesSheet } from './ManageCategoriesSheet';
import { groupByCategory } from './groupByCategory';

export function HabitsPage() {
  const navigate = useNavigate();
  const [showArchived, setShowArchived] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editHabit, setEditHabit] = useState<Habit | undefined>(undefined);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  const { data: habits = [], isLoading } = useHabits();
  const { archiveHabit, updateSortOrder } = useHabitMutations();

  const filtered = habits.filter((h) => (showArchived ? true : !h.is_archived));

  const groups = groupByCategory(filtered, 'list');

  function handleEdit(habit: Habit) {
    setEditHabit(habit);
    setSheetOpen(true);
  }

  function handleArchive(habit: Habit) {
    archiveHabit.mutate({ id: habit.id, is_archived: !habit.is_archived });
  }

  function handleReorder(id: string, newSortOrder: number) {
    updateSortOrder.mutate({ id, sort_order: newSortOrder });
  }

  function handleSheetClose() {
    setSheetOpen(false);
    setEditHabit(undefined);
  }

  return (
    <div className="container mx-auto max-w-2xl px-4 py-6">
      <PageHeader
        title="Habits"
        className="mb-4"
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCategoriesOpen(true)}
              aria-label="Manage categories"
              className="text-muted-foreground"
            >
              <Tag size={14} />
              Categories
            </Button>

            <Checkbox checked={showArchived} onCheckedChange={setShowArchived}>
              Show archived
            </Checkbox>
          </>
        }
      />

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : filtered.length === 0 ? (
        <div
          data-testid="empty-habits"
          className="text-muted-foreground flex flex-col items-center gap-3 py-16"
        >
          <p className="text-lg">No habits yet</p>
          <p className="text-sm">Tap + to add your first habit</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <SortableCategoryGroup
              key={group.categoryId ?? 'uncategorized'}
              categoryName={group.categoryName}
              habits={group.habits}
              onView={(habit) => {
                // A pending habit has no detail page on the server yet.
                if (!isPendingItem(habit)) void navigate(`/habits/${habit.id}`);
              }}
              onEdit={handleEdit}
              onArchive={handleArchive}
              onReorder={handleReorder}
            />
          ))}
        </div>
      )}

      {/* FAB: sits above the shell's mobile bottom nav */}
      <Button
        type="button"
        size="icon"
        onClick={() => {
          setEditHabit(undefined);
          setSheetOpen(true);
        }}
        aria-label="Add habit"
        className="fixed right-4 bottom-20 size-14 rounded-full shadow-lg"
      >
        <Plus className="size-6" aria-hidden="true" />
      </Button>

      {sheetOpen && (
        <HabitCreationSheet onClose={handleSheetClose} editHabit={editHabit} />
      )}

      {categoriesOpen && (
        <ManageCategoriesSheet onClose={() => setCategoriesOpen(false)} />
      )}
    </div>
  );
}
