import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as dataAccess from '@cockpit-app/year-goals-data-access';
import {
  createGoalCategoryMock,
  createGoalMock,
} from '@cockpit-app/year-goals-data-access/testing';
import { PlanPage } from './PlanPage';

vi.mock('@cockpit-app/year-goals-data-access', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useYearGoals: vi.fn(),
  useGoalYears: vi.fn(() => ({ data: [] })),
  useGoalCategories: vi.fn(),
  useCreateGoalCategory: vi.fn(),
  useYearGoalMutations: vi.fn(),
}));

const createGoal = { mutateAsync: vi.fn(), mutate: vi.fn() };
const updateGoal = { mutateAsync: vi.fn(), mutate: vi.fn() };
const deleteGoal = { mutateAsync: vi.fn(), mutate: vi.fn() };
const dropGoal = { mutate: vi.fn() };
const takeBackGoal = { mutate: vi.fn() };
const createCategory = { mutateAsync: vi.fn() };

function mockData(goals: dataAccess.YearGoal[] = []) {
  vi.mocked(dataAccess.useYearGoals).mockReturnValue({ data: goals } as never);
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('PlanPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 15));
    createGoal.mutateAsync.mockResolvedValue({});
    updateGoal.mutateAsync.mockResolvedValue({});
    createCategory.mutateAsync.mockResolvedValue(
      createGoalCategoryMock({ id: 'new-cat', name: 'Culture' }),
    );
    vi.mocked(dataAccess.useGoalCategories).mockReturnValue({
      data: [],
    } as never);
    vi.mocked(dataAccess.useCreateGoalCategory).mockReturnValue(
      createCategory as never,
    );
    vi.mocked(dataAccess.useYearGoalMutations).mockReturnValue({
      createGoal,
      updateGoal,
      deleteGoal,
      dropGoal,
      takeBackGoal,
    } as never);
    mockData();
  });

  it('shows an empty state when no goals are planned', () => {
    render(<PlanPage />);

    expect(
      screen.getByRole('heading', { name: 'Plan the year' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No goals planned')).toBeInTheDocument();
  });

  it('adds a goal with a name, target, unit and starting amount', async () => {
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fill('Unit (optional)', 'films');
    fill('Starting amount (optional)', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith({
        year: 2026,
        name: '30 films',
        type: 'counter',
        target: 30,
        direction: null,
        format: null,
        unit: 'films',
        category_id: null,
        starting_amount: 4,
      }),
    );
  });

  it('adds an average that is at most 1h, saving the target in minutes', async () => {
    render(<PlanPage />);

    fill('Name', 'YouTube');
    fill('Type', 'average');
    fill('Direction', 'at_most');
    fill('Format', 'duration');
    fill('Target', '1h');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith({
        year: 2026,
        name: 'YouTube',
        type: 'average',
        target: 60,
        direction: 'at_most',
        format: 'duration',
        unit: null,
        category_id: null,
        starting_amount: 0,
      }),
    );
  });

  it('says what format a target is expected in', () => {
    render(<PlanPage />);

    fill('Name', 'YouTube');
    fill('Type', 'average');
    fill('Format', 'duration');
    fill('Target', 'a lot');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    expect(
      screen.getByText('Enter a duration such as 1h 30m or 50m'),
    ).toBeVisible();
    expect(createGoal.mutateAsync).not.toHaveBeenCalled();
  });

  it('hides the starting amount of a monthly goal', () => {
    render(<PlanPage />);

    fill('Type', 'monthly');

    expect(screen.queryByLabelText('Starting amount (optional)')).toBeNull();
  });

  it("can't change the type of a goal that has results", () => {
    mockData([
      createGoalMock({ name: 'Films', months: [{ month: 3, amount: 1 }] }),
    ]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Films' }));

    expect(
      within(screen.getByRole('form', { name: 'Edit Films' })).getByLabelText(
        'Type',
      ),
    ).toBeDisabled();
  });

  it('says what is missing and saves nothing without a target', async () => {
    render(<PlanPage />);

    fill('Name', '30 films');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    expect(await screen.findByText('Target is required')).toBeVisible();
    expect(createGoal.mutateAsync).not.toHaveBeenCalled();
  });

  it('creates a category while adding a goal', async () => {
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fill('Category', '__new__');
    fill('New category name', 'Culture');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 'new-cat' }),
      ),
    );
    expect(createCategory.mutateAsync).toHaveBeenCalledWith('Culture');
  });

  it('uses the category created by a failed save when saving again', async () => {
    createGoal.mutateAsync.mockRejectedValueOnce(new Error('boom'));
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fill('Category', '__new__');
    fill('New category name', 'Culture');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));
    expect(await screen.findByText(/could not be saved/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledTimes(2),
    );
    expect(createGoal.mutateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ category_id: 'new-cat' }),
    );
    expect(createCategory.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('uses an existing category typed as a new one', async () => {
    vi.mocked(dataAccess.useGoalCategories).mockReturnValue({
      data: [createGoalCategoryMock({ id: 'c1', name: 'Culture' })],
    } as never);
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fill('Category', '__new__');
    fill('New category name', ' culture ');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 'c1' }),
      ),
    );
    expect(createCategory.mutateAsync).not.toHaveBeenCalled();
  });

  it('creates a category and reuses it when saving an edit fails once', async () => {
    mockData([createGoalMock({ name: 'Films' })]);
    updateGoal.mutateAsync.mockRejectedValueOnce(new Error('boom'));
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Films' }));
    fill('Category', '__new__');
    fill('New category name', 'Culture');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/could not be saved/)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateGoal.mutateAsync).toHaveBeenCalledTimes(2),
    );
    expect(updateGoal.mutateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ category_id: 'new-cat' }),
    );
    expect(createCategory.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('uses an existing category', async () => {
    vi.mocked(dataAccess.useGoalCategories).mockReturnValue({
      data: [createGoalCategoryMock({ id: 'c1', name: 'Culture' })],
    } as never);
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fill('Category', 'c1');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: 'c1' }),
      ),
    );
  });

  it('tells the User when saving fails', async () => {
    createGoal.mutateAsync.mockRejectedValue(new Error('boom'));
    render(<PlanPage />);

    fill('Name', '30 films');
    fill('Target', '30');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    expect(await screen.findByText(/could not be saved/)).toBeVisible();
  });

  it('plans next year when asked to', async () => {
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: '2027' }));
    expect(dataAccess.useYearGoals).toHaveBeenLastCalledWith(2027);
    fill('Name', 'Trip');
    fill('Target', '1');
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }));

    await waitFor(() =>
      expect(createGoal.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ year: 2027 }),
      ),
    );
  });

  it('edits a goal', async () => {
    const goal = createGoalMock({ name: 'Films', target: 30, unit: 'films' });
    mockData([goal]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Films' }));
    const form = screen.getByRole('form', { name: 'Edit Films' });
    fireEvent.change(within(form).getByLabelText('Target'), {
      target: { value: '40' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateGoal.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ id: goal.id, target: 40 }),
      ),
    );
  });

  it('stops editing on Cancel', () => {
    mockData([createGoalMock({ name: 'Films' })]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit Films' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('form', { name: 'Edit Films' })).toBeNull();
  });

  it('deletes a goal after confirming', () => {
    const goal = createGoalMock({ name: 'Films', category_name: 'Culture' });
    mockData([goal]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Films' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(deleteGoal.mutate).toHaveBeenCalledWith(goal.id);
  });

  it('drops a goal with a reason after confirming', () => {
    const goal = createGoalMock({ name: 'Films' });
    mockData([goal]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Drop Films' }));
    fireEvent.change(screen.getByLabelText('Reason (optional)'), {
      target: { value: 'No time' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Drop' }));

    expect(dropGoal.mutate).toHaveBeenCalledWith({
      id: goal.id,
      reason: 'No time',
    });
  });

  it('changes nothing when dropping is cancelled', () => {
    mockData([createGoalMock({ name: 'Films' })]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Drop Films' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(dropGoal.mutate).not.toHaveBeenCalled();
  });

  it('takes a dropped goal back', () => {
    const goal = createGoalMock({ name: 'Films', dropped: true });
    mockData([goal]);
    render(<PlanPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Take back Films' }));

    expect(takeBackGoal.mutate).toHaveBeenCalledWith(goal.id);
  });

  it('says when a goal of a past year was not achieved', () => {
    mockData([createGoalMock({ name: 'Films', not_achieved: true })]);
    render(<PlanPage />);

    expect(screen.getByText(/Not achieved/)).toBeInTheDocument();
  });
});
