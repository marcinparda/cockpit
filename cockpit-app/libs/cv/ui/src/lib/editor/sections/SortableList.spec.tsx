import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { DragEndEvent } from '@dnd-kit/core';
import { SortableItem, SortableList } from './SortableList';

let dragEnd: (event: DragEndEvent) => void = () => undefined;

// jsdom can't drive a real drag; capture the drag-end handler instead.
vi.mock('@dnd-kit/core', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DndContext: ({
    onDragEnd,
    children,
  }: {
    onDragEnd: (event: DragEndEvent) => void;
    children: ReactNode;
  }) => {
    dragEnd = onDragEnd;
    return children;
  },
}));

function drag(activeId: string, overId: string | null) {
  dragEnd({
    active: { id: activeId },
    over: overId === null ? null : { id: overId },
  } as DragEndEvent);
}

describe('SortableList', () => {
  const onReorder = vi.fn();

  beforeEach(() => {
    onReorder.mockReset();
    render(
      <SortableList
        idPrefix="item"
        items={['a', 'b', 'c']}
        onReorder={onReorder}
        renderItem={(item, _index, id) => (
          <SortableItem id={id} className="p-2">
            <span>{item}</span>
          </SortableItem>
        )}
      />,
    );
  });

  it('renders every item with a drag handle', () => {
    expect(screen.getByText('a')).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: 'Drag to reorder' }),
    ).toHaveLength(3);
  });

  it('moves the dragged item to the drop position', () => {
    drag('item-0', 'item-2');
    expect(onReorder).toHaveBeenCalledWith(['b', 'c', 'a']);
  });

  it('ignores a drop on itself or outside the list', () => {
    drag('item-1', 'item-1');
    drag('item-1', null);
    expect(onReorder).not.toHaveBeenCalled();
  });
});
