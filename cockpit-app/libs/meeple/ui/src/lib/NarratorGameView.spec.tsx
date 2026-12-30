import type { ReactNode } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DragEndEvent } from '@dnd-kit/core';
import { NarratorGameView } from './NarratorGameView';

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

const NONE = { create: false, update: false, delete: false };
const ALL = { create: true, update: true, delete: true };

const recordings = [
  { id: 'r1', name: 'Rules', durationSeconds: 14 },
  { id: 'r2', name: 'Night falls', durationSeconds: 82 },
  { id: 'r3', name: 'Morning', durationSeconds: null },
];

function renderView(props: Partial<Parameters<typeof NarratorGameView>[0]>) {
  const handlers = {
    onBack: vi.fn(),
    onPlay: vi.fn(),
    onToggle: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onReplay: vi.fn(),
    onDownload: vi.fn(),
    onRemoveDownload: vi.fn(),
    onUpload: vi.fn(),
    onRenameRecording: vi.fn(),
    onReorderRecordings: vi.fn(),
    onDeleteRecording: vi.fn(),
    onRenameGame: vi.fn(),
    onDeleteGame: vi.fn(),
  };
  render(
    <NarratorGameView
      name="Catan"
      recordings={recordings}
      current={null}
      playing={false}
      position={0}
      duration={null}
      downloaded={false}
      canDownload={false}
      busy={false}
      error={null}
      access={NONE}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

describe('NarratorGameView', () => {
  it('shows the first recording, its length and the list before anything plays', () => {
    renderView({});

    expect(
      screen.getByRole('heading', { level: 1, name: 'Catan' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Recording 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('0:00 of 0:14')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      ['Rules0:14', 'Night falls1:22', 'Morning'],
    );
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  });

  it('plays the recording tapped in the list', () => {
    const { onPlay } = renderView({});

    fireEvent.click(screen.getByRole('button', { name: /Night falls/ }));

    expect(onPlay).toHaveBeenCalledWith(1);
  });

  it('shows the playing recording, how far it got and marks it in the list', () => {
    renderView({ current: 1, playing: true, position: 41, duration: 82.4 });

    expect(screen.getByText('Recording 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Playing: Night falls')).toBeInTheDocument();
    expect(screen.getByText('0:41 of 1:22')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '50',
    );
    expect(
      screen.getByRole('button', { name: /Night falls/, current: true }),
    ).toBeInTheDocument();
  });

  it('drives play, next, previous and replay', () => {
    const h = renderView({ current: 2, playing: true });

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));

    expect(h.onToggle).toHaveBeenCalled();
    expect(h.onPrevious).toHaveBeenCalled();
    expect(h.onReplay).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('has no mode that turns to the next recording by itself', () => {
    renderView({});

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.queryByText(/Pause between/)).not.toBeInTheDocument();
  });

  it('shows a basic User only the player and the list', () => {
    renderView({ access: NONE });

    expect(screen.queryByLabelText('Add recordings')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Move|Rename|Delete)/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save on this phone' }),
    ).not.toBeInTheDocument();
  });

  it('gives a User who may change grips to drag and pencils to rename', () => {
    renderView({ access: { create: false, update: true, delete: false } });

    expect(
      screen
        .getAllByRole('button', { name: /^Move / })
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Move Rules', 'Move Night falls', 'Move Morning']);
    expect(
      screen.getByRole('button', { name: 'Rename Rules' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Rename game' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Add recordings')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();
  });

  it('moves a dropped recording to where it was dropped', () => {
    const { onReorderRecordings } = renderView({ access: ALL });

    drag('r1', 'r3');

    expect(onReorderRecordings).toHaveBeenCalledWith(['r2', 'r3', 'r1']);
  });

  it('ignores a drop on itself or outside the list', () => {
    const { onReorderRecordings } = renderView({ access: ALL });

    drag('r2', 'r2');
    drag('r2', null);

    expect(onReorderRecordings).not.toHaveBeenCalled();
  });

  it('holds the grips still while a change is under way', () => {
    renderView({ access: ALL, busy: true });

    for (const grip of screen.getAllByRole('button', { name: /^Move / }))
      expect(grip).toBeDisabled();
  });

  it('lets a User who may only add upload, and nothing else', () => {
    renderView({ access: { create: true, update: false, delete: false } });

    expect(screen.getByLabelText('Add recordings')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Move|Rename|Delete)/ }),
    ).not.toBeInTheDocument();
  });

  it('puts a trash button at the end of each row for a User who may delete', () => {
    renderView({ access: { create: false, update: false, delete: true } });

    const row = screen.getAllByRole('listitem')[0];
    const buttons = within(row).getAllByRole('button');
    expect(buttons.at(-1)).toHaveAccessibleName('Delete Rules');
    expect(
      screen.getByRole('button', { name: 'Delete game' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^(Move|Rename)/ }),
    ).not.toBeInTheDocument();
  });

  it('lets the owner upload, rename and delete', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const h = renderView({ access: ALL });

    const file = new File(['x'], 'a.wav', { type: 'audio/wav' });
    fireEvent.change(screen.getByLabelText('Add recordings'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rename Rules' }));
    fireEvent.change(screen.getByLabelText('Recording name'), {
      target: { value: 'How to play' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Night falls' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete game' }));

    expect(h.onUpload).toHaveBeenCalledWith([file]);
    expect(h.onRenameRecording).toHaveBeenCalledWith(0, 'How to play');
    expect(h.onDeleteRecording).toHaveBeenCalledWith(1);
    expect(h.onDeleteGame).toHaveBeenCalled();
  });

  it('keeps a recording when its deletion is not confirmed', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const h = renderView({ access: ALL });

    fireEvent.click(screen.getByRole('button', { name: 'Delete Rules' }));

    expect(h.onDeleteRecording).not.toHaveBeenCalled();
  });

  it('renames the game', () => {
    const h = renderView({ access: ALL });

    fireEvent.click(screen.getByRole('button', { name: 'Rename game' }));
    fireEvent.change(screen.getByLabelText('Game name'), {
      target: { value: 'Carcassonne' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(h.onRenameGame).toHaveBeenCalledWith('Carcassonne');
  });

  it('says when the game has no recordings', () => {
    renderView({ recordings: [] });

    expect(
      screen.getByText('No recordings in this game yet.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Play' }),
    ).not.toBeInTheDocument();
  });

  it('saves the game on the phone when offered', () => {
    const h = renderView({ canDownload: true });

    fireEvent.click(screen.getByRole('button', { name: 'Save on this phone' }));

    expect(h.onDownload).toHaveBeenCalled();
  });

  it('says a saved game plays without a network', () => {
    const h = renderView({ canDownload: true, downloaded: true });

    expect(screen.getByText(/saved on this phone/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove from this phone' }),
    );
    expect(h.onRemoveDownload).toHaveBeenCalled();
  });

  it('shows an error', () => {
    renderView({ error: 'a.txt: Only audio files are accepted' });

    expect(screen.getByRole('alert')).toHaveTextContent('Only audio files');
  });
});
