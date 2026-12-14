import { useState } from 'react';
import {
  Habit,
  PresetHabit,
  useCategories,
  useHabitMutations,
  usePresets,
} from '@cockpit-app/habits-data-access';
import {
  ColorSwatchPicker,
  DEFAULT_SWATCH_COLOR,
  HABIT_COLORS,
  IconPicker,
  SCHEDULE_SHORTCUTS,
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@cockpit-app/habits-ui';
import {
  Badge,
  Button,
  TabBar,
  TabPanel,
  type TabBarItem,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@cockpit-app/shared-react-ui';

type CreationTab = 'quick-add' | 'browse';

const TABS: readonly TabBarItem<CreationTab>[] = [
  { id: 'quick-add', label: 'Quick Add' },
  { id: 'browse', label: 'Browse Templates' },
];

/** The dropdowns portal outside the sheet: they stack above its z-60 overlay or the overlay eats their clicks. */
const ABOVE_SHEET = 'z-[70]';

/** Radix Select reserves '' for "no value", so "No category" needs its own key. */
const NO_CATEGORY = '__none__';

interface HabitCreationSheetProps {
  onClose: () => void;
  editHabit?: Habit;
}

interface FormState {
  name: string;
  type: Habit['type'] | '';
  icon: string;
  color: string;
  category_id: string;
  schedule_interval_days: string;
  target_value: string;
  streak_mode: Habit['streak_mode'];
}

interface FormErrors {
  name?: string;
  type?: string;
}

const DEFAULT_FORM: FormState = {
  name: '',
  type: '',
  icon: 'Star',
  color: DEFAULT_SWATCH_COLOR,
  category_id: '',
  schedule_interval_days: '1',
  target_value: '',
  streak_mode: 'soft',
};

/** The form's "every N days" text as a whole number of at least 1. */
function parseInterval(value: string): number {
  const days = Math.floor(Number(value));
  return Number.isFinite(days) && days >= 1 ? days : 1;
}

function formFromHabit(habit: Habit): FormState {
  return {
    name: habit.name,
    type: habit.type,
    icon: habit.icon,
    color: habit.color ?? DEFAULT_SWATCH_COLOR,
    category_id: habit.category_id ?? '',
    schedule_interval_days: habit.schedule_interval_days.toString(),
    target_value: habit.target_value?.toString() ?? '',
    streak_mode: habit.streak_mode,
  };
}

export function HabitCreationSheet({
  onClose,
  editHabit,
}: HabitCreationSheetProps) {
  const [activeTab, setActiveTab] = useState<CreationTab>('quick-add');
  const [form, setForm] = useState<FormState>(
    editHabit ? formFromHabit(editHabit) : DEFAULT_FORM,
  );
  const [errors, setErrors] = useState<FormErrors>({});

  const { createHabit, updateHabit } = useHabitMutations();
  const { data: categories = [] } = useCategories();
  const { data: presets = [] } = usePresets();

  function validate(): boolean {
    const next: FormErrors = {};
    if (!form.name.trim()) next.name = 'Name is required';
    if (!form.type) next.type = 'Type is required';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function handleSubmit() {
    const { type } = form;
    if (!validate() || !type) return;

    const payload = {
      name: form.name.trim(),
      type,
      icon: form.icon,
      color: form.color,
      category_id: form.category_id || null,
      schedule_interval_days: parseInterval(form.schedule_interval_days),
      target_value: form.target_value
        ? parseFloat(form.target_value)
        : undefined,
      streak_mode: form.streak_mode,
    };

    if (editHabit) {
      updateHabit.mutate(
        { id: editHabit.id, ...payload },
        { onSuccess: onClose },
      );
    } else {
      createHabit.mutate(payload, { onSuccess: onClose });
    }
  }

  function handlePresetClick(preset: PresetHabit) {
    setForm((prev) => ({
      ...prev,
      name: preset.name,
      schedule_interval_days: preset.default_interval_days.toString(),
      target_value: preset.default_target_value?.toString() ?? '',
    }));
    setActiveTab('quick-add');
  }

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        aria-label={editHabit ? 'Edit habit' : 'Add habit'}
        className="h-[85vh] gap-0"
      >
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle>{editHabit ? 'Edit Habit' : 'Add Habit'}</SheetTitle>
        </SheetHeader>

        <TabBar
          idBase="habit-creation"
          tabs={TABS}
          value={activeTab}
          onChange={setActiveTab}
        />
        <TabPanel
          idBase="habit-creation"
          value={activeTab}
          className="flex-1 overflow-y-auto px-4 py-4"
        >
          {activeTab === 'quick-add' ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <Label htmlFor="habit-name">Habit Name</Label>
                <Input
                  id="habit-name"
                  type="text"
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, name: e.target.value }))
                  }
                  maxLength={100}
                  placeholder="e.g. Morning run"
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'name-error' : undefined}
                />
                {errors.name && (
                  <p id="name-error" className="text-destructive text-sm">
                    {errors.name}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="habit-type">Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(value) =>
                    setForm((p) => ({ ...p, type: value as Habit['type'] }))
                  }
                >
                  <SelectTrigger
                    id="habit-type"
                    aria-invalid={errors.type ? true : undefined}
                    aria-describedby={errors.type ? 'type-error' : undefined}
                  >
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent className={ABOVE_SHEET}>
                    <SelectItem value="boolean">Boolean (yes/no)</SelectItem>
                    <SelectItem value="numeric">Numeric</SelectItem>
                    <SelectItem value="text">Text</SelectItem>
                  </SelectContent>
                </Select>
                {errors.type && (
                  <p id="type-error" className="text-destructive text-sm">
                    {errors.type}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Icon</span>
                <IconPicker
                  selected={form.icon}
                  onSelect={(key) => setForm((p) => ({ ...p, icon: key }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">Color</span>
                <ColorSwatchPicker
                  colors={HABIT_COLORS}
                  value={form.color}
                  onChange={(c) => setForm((p) => ({ ...p, color: c }))}
                  aria-label="Color"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="habit-category">Category</Label>
                <Select
                  value={form.category_id || NO_CATEGORY}
                  onValueChange={(value) =>
                    setForm((p) => ({
                      ...p,
                      category_id: value === NO_CATEGORY ? '' : value,
                    }))
                  }
                >
                  <SelectTrigger id="habit-category">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={ABOVE_SHEET}>
                    <SelectItem value={NO_CATEGORY}>No category</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="habit-interval">Repeat every (days)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="habit-interval"
                    type="number"
                    min={1}
                    step={1}
                    value={form.schedule_interval_days}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        schedule_interval_days: e.target.value,
                      }))
                    }
                    className="w-24"
                  />
                  {SCHEDULE_SHORTCUTS.map(({ label, days }) => (
                    <Button
                      key={label}
                      type="button"
                      size="sm"
                      aria-pressed={
                        parseInterval(form.schedule_interval_days) === days
                      }
                      variant={
                        parseInterval(form.schedule_interval_days) === days
                          ? 'default'
                          : 'outline'
                      }
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          schedule_interval_days: days.toString(),
                        }))
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
              {form.type === 'numeric' && (
                <div className="flex flex-col gap-1">
                  <Label htmlFor="habit-target">Target</Label>
                  <Input
                    id="habit-target"
                    type="number"
                    value={form.target_value}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, target_value: e.target.value }))
                    }
                    placeholder="e.g. 30"
                    min={0}
                  />
                </div>
              )}
              <div className="flex flex-col gap-1">
                <Label htmlFor="habit-streak">Streak Mode</Label>
                <Select
                  value={form.streak_mode}
                  onValueChange={(value) =>
                    setForm((p) => ({
                      ...p,
                      streak_mode: value as Habit['streak_mode'],
                    }))
                  }
                >
                  <SelectTrigger id="habit-streak">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={ABOVE_SHEET}>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="soft">Soft</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {presets.map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  variant="outline"
                  onClick={() => handlePresetClick(preset)}
                  className="h-auto flex-col items-start gap-1 rounded-xl p-3 text-left whitespace-normal"
                >
                  <span className="font-medium">{preset.name}</span>
                  <Badge
                    variant="secondary"
                    className="mt-1 rounded-full capitalize"
                  >
                    {preset.category_key.replace(/_/g, ' ')}
                  </Badge>
                </Button>
              ))}
            </div>
          )}
        </TabPanel>
        {activeTab === 'quick-add' && (
          <SheetFooter className="border-t px-4 py-3">
            <Button
              type="button"
              size="lg"
              onClick={handleSubmit}
              disabled={createHabit.isPending || updateHabit.isPending}
            >
              {editHabit ? 'Save Changes' : 'Add Habit'}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
