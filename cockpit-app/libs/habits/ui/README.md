# habits-ui

Presentational Habits components plus the icon/colour sets (`HABIT_ICONS`, `HABIT_COLORS`, `CATEGORY_COLORS`, `DEFAULT_SWATCH_COLOR`) and local-date helpers they use.

| Component                                                              | Purpose                                                                                                                          |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `DayStrip`                                                             | Week strip with per-day completion state                                                                                         |
| `HeatmapCalendar` (+ `heatmapRange`)                                   | Completion heatmap for a habit                                                                                                   |
| `LineBarChart`                                                         | Value-over-time chart                                                                                                            |
| `IconPicker`                                                           | Habit icon grid                                                                                                                  |
| `ColorSwatchPicker`                                                    | Row of colour swatches, `size` sm/md/lg                                                                                          |
| `SortableHabitRow`, `SortableCategoryGroup`                            | Drag-to-reorder habit list, generic over `SortableHabit`                                                                         |
| `StreakBadge`                                                          | Inline "🔥 N" streak pill                                                                                                        |
| `ConfettiAnimation`                                                    | All-done celebration                                                                                                             |
| `PageHeader`                                                           | Page `<h1>` with description, leading and actions slots                                                                          |
| `SectionHeading`                                                       | `<h2>`/`<h3>` below the page title, variants `section`/`subsection`/`group`                                                      |
| `SegmentedControl`                                                     | Pressed-button option group                                                                                                      |
| `Sheet` (+ `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`) | Radix bottom sheet with a corner Close button; an `aria-label` on `SheetContent` names the dialog instead of the title           |
| `ClockTimePicker`                                                      | 24h clock dial in a popover: hour (inner ring 00–11, outer 12–23), then minute (5-minute marks); `value`/`onChange` as `"HH:MM"` |
| `Checkbox`, `Switch`                                                   | Labelled toggles                                                                                                                 |
| `ProgressBar`                                                          | `role="progressbar"` bar                                                                                                         |
| `Spinner`                                                              | `role="status"` loading spinner                                                                                                  |

Primitives here move to `shared-react-ui` once a second App needs them (`TabBar` and `Textarea` already did, when CV adopted them).

Tags: `scope:habits`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)). Components define their own prop shapes instead of importing API types.

## Running unit tests

Run `nx test habits-ui`.
