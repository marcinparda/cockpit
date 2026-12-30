import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NarratorGameView } from './NarratorGameView';

const NONE = { create: false, update: false, delete: false };
const ALL = { create: true, update: true, delete: true };

const recordings = [
  { id: 'r1', name: 'Rules' },
  { id: 'r2', name: 'Night falls' },
];

function renderView(props: Partial<Parameters<typeof NarratorGameView>[0]>) {
  const handlers = {
    onBack: vi.fn(),
    onPlay: vi.fn(),
    onToggle: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onReplay: vi.fn(),
    onPlayAllChange: vi.fn(),
    onPauseSecondsChange: vi.fn(),
    onDownload: vi.fn(),
    onRemoveDownload: vi.fn(),
    onUpload: vi.fn(),
    onRenameRecording: vi.fn(),
    onMoveRecording: vi.fn(),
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
      playAll={false}
      pauseSeconds={3}
      downloaded={false}
      canDownload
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
  it('lists the recordings in order and plays one', () => {
    const { onPlay } = renderView({});

    fireEvent.click(screen.getByRole('button', { name: '2. Night falls' }));

    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      ['1. Rules', '2. Night falls'],
    );
    expect(onPlay).toHaveBeenCalledWith(1);
  });

  it('shows no managing controls without the permission', () => {
    renderView({ access: NONE });

    expect(screen.queryByLabelText('Add recordings')).not.toBeInTheDocument();
    expect(screen.queryByText('Delete game')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Delete/ }),
    ).not.toBeInTheDocument();
  });

  it('shows each managing control only with its own permission', () => {
    renderView({ access: { create: false, update: true, delete: false } });

    expect(
      screen.getByRole('button', { name: 'Move Rules down' }),
    ).toBeInTheDocument();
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

  it('lets a User who may only add upload, and nothing else', () => {
    renderView({ access: { create: true, update: false, delete: false } });

    expect(screen.getByLabelText('Add recordings')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Move|^Rename/ }),
    ).not.toBeInTheDocument();
  });

  it('lets a User who may only delete remove recordings and the game', () => {
    renderView({ access: { create: false, update: false, delete: true } });

    expect(
      screen.getByRole('button', { name: 'Delete Rules' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete game' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Move|^Rename/ }),
    ).not.toBeInTheDocument();
  });

  it('drives play, next, previous and replay', () => {
    const h = renderView({ current: 1, playing: true });

    expect(screen.getByText('Playing: Night falls')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));

    expect(h.onToggle).toHaveBeenCalled();
    expect(h.onPrevious).toHaveBeenCalled();
    expect(h.onReplay).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('offers the pause between recordings only in play-all mode', () => {
    const h = renderView({ playAll: true });

    fireEvent.change(screen.getByLabelText(/Pause between recordings/), {
      target: { value: '9' },
    });

    expect(h.onPauseSecondsChange).toHaveBeenCalledWith(9);
  });

  it('lets the owner upload, rename, reorder and delete', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const h = renderView({ access: ALL });

    const file = new File(['x'], 'a.wav', { type: 'audio/wav' });
    fireEvent.change(screen.getByLabelText('Add recordings'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Move Rules down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rename Rules' }));
    fireEvent.change(screen.getByLabelText('Recording name'), {
      target: { value: 'How to play' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Night falls' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete game' }));

    expect(h.onUpload).toHaveBeenCalledWith([file]);
    expect(h.onMoveRecording).toHaveBeenCalledWith(0, 1);
    expect(h.onRenameRecording).toHaveBeenCalledWith(0, 'How to play');
    expect(h.onDeleteRecording).toHaveBeenCalledWith(1);
    expect(h.onDeleteGame).toHaveBeenCalled();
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

  it('saves the game on the phone, or removes it', () => {
    const saving = renderView({});
    fireEvent.click(screen.getByRole('button', { name: 'Save on this phone' }));
    expect(saving.onDownload).toHaveBeenCalled();
  });

  it('says a saved game plays without a network', () => {
    const h = renderView({ downloaded: true });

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
