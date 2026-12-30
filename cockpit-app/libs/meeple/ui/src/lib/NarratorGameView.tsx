import { useState } from 'react';
import { Input, Switch } from '@cockpit-app/shared-react-ui';
import { PaperSheet } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';

interface NarratorRecordingItem {
  id: string;
  name: string;
}

/** What the User may change: each control follows its own action of the `meeple` Permission. */
export interface NarratorAccess {
  create: boolean;
  update: boolean;
  delete: boolean;
}

interface NarratorGameViewProps {
  name: string;
  recordings: NarratorRecordingItem[];
  /** Index of the recording playing or paused, or null before the first. */
  current: number | null;
  playing: boolean;
  playAll: boolean;
  /** Seconds of silence between recordings in play-all mode. */
  pauseSeconds: number;
  downloaded: boolean;
  /** Whether the phone can save games (needs the browser's Cache API). */
  canDownload: boolean;
  /** True while a download or a change is under way. */
  busy: boolean;
  error: string | null;
  access: NarratorAccess;
  onBack: () => void;
  onPlay: (index: number) => void;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onReplay: () => void;
  onPlayAllChange: (playAll: boolean) => void;
  onPauseSecondsChange: (seconds: number) => void;
  onDownload: () => void;
  onRemoveDownload: () => void;
  onUpload: (files: File[]) => void;
  onRenameRecording: (index: number, name: string) => void;
  onMoveRecording: (index: number, by: -1 | 1) => void;
  onDeleteRecording: (index: number) => void;
  onRenameGame: (name: string) => void;
  onDeleteGame: () => void;
}

/** The picker's filter: audio types plus the extensions some phones send untyped. */
const AUDIO_ACCEPT =
  'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.webm,.flac,.mp4,.3gp';

/** One game: play its recordings in order; the owner also manages them. */
export function NarratorGameView({
  name,
  recordings,
  current,
  playing,
  playAll,
  pauseSeconds,
  downloaded,
  canDownload,
  busy,
  error,
  access,
  onBack,
  onDeleteGame,
  onDeleteRecording,
  onDownload,
  onMoveRecording,
  onNext,
  onPauseSecondsChange,
  onPlay,
  onPlayAllChange,
  onPrevious,
  onRemoveDownload,
  onRenameGame,
  onRenameRecording,
  onReplay,
  onToggle,
  onUpload,
}: NarratorGameViewProps) {
  const [editing, setEditing] = useState<number | 'game' | null>(null);
  const [draft, setDraft] = useState('');

  function edit(target: number | 'game', text: string) {
    setEditing(target);
    setDraft(text);
  }

  function save() {
    const text = draft.trim();
    if (text) {
      if (editing === 'game') onRenameGame(text);
      else if (editing !== null) onRenameRecording(editing, text);
    }
    setEditing(null);
  }

  const playingName = current === null ? null : recordings[current]?.name;

  return (
    <>
      <WoodButtonBack onBack={onBack} />
      <PaperSheet title={name}>
        <p aria-live="polite" className="min-h-6 font-bold">
          {playingName
            ? `${playing ? 'Playing' : 'Paused'}: ${playingName}`
            : 'Press play to start.'}
        </p>
        <div className="grid grid-cols-4 gap-2">
          <WoodButton
            className="px-0"
            aria-label="Previous"
            disabled={current === null || current === 0}
            onClick={onPrevious}
          >
            ⏮
          </WoodButton>
          <WoodButton
            className="px-0"
            aria-label={playing ? 'Pause' : 'Play'}
            disabled={recordings.length === 0}
            onClick={onToggle}
          >
            {playing ? '⏸' : '▶'}
          </WoodButton>
          <WoodButton
            className="px-0"
            aria-label="Next"
            disabled={current === null || current >= recordings.length - 1}
            onClick={onNext}
          >
            ⏭
          </WoodButton>
          <WoodButton
            className="px-0"
            aria-label="Replay"
            disabled={current === null}
            onClick={onReplay}
          >
            ↺
          </WoodButton>
        </div>

        <div className="flex min-h-11 items-center justify-between gap-3">
          <span id="play-all-label">Play everything in order</span>
          <Switch
            checked={playAll}
            aria-labelledby="play-all-label"
            onCheckedChange={onPlayAllChange}
          />
        </div>
        {playAll && (
          <label className="flex items-center justify-between gap-3">
            <span>Pause between recordings, in seconds</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={600}
              className="w-24"
              value={pauseSeconds}
              onChange={(e) =>
                onPauseSecondsChange(
                  Math.max(0, Math.min(600, Number(e.target.value) || 0)),
                )
              }
            />
          </label>
        )}

        {recordings.length === 0 ? (
          <p>No recordings in this game yet.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {recordings.map((recording, index) => (
              <li key={recording.id} className="flex items-center gap-2">
                {editing === index ? (
                  <RenameForm
                    label="Recording name"
                    draft={draft}
                    onDraft={setDraft}
                    onSave={save}
                  />
                ) : (
                  <>
                    <WoodButton
                      className="min-w-0 flex-1 justify-start"
                      aria-current={current === index ? 'true' : undefined}
                      onClick={() => onPlay(index)}
                    >
                      <span className="truncate">
                        {index + 1}. {recording.name}
                      </span>
                    </WoodButton>
                    {access.update && (
                      <>
                        <SmallButton
                          label={`Move ${recording.name} up`}
                          disabled={index === 0 || busy}
                          onClick={() => onMoveRecording(index, -1)}
                          text="↑"
                        />
                        <SmallButton
                          label={`Move ${recording.name} down`}
                          disabled={index === recordings.length - 1 || busy}
                          onClick={() => onMoveRecording(index, 1)}
                          text="↓"
                        />
                        <SmallButton
                          label={`Rename ${recording.name}`}
                          onClick={() => edit(index, recording.name)}
                          text="✎"
                        />
                      </>
                    )}
                    {access.delete && (
                      <SmallButton
                        label={`Delete ${recording.name}`}
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Delete "${recording.name}"?`))
                            onDeleteRecording(index);
                        }}
                        text="✕"
                      />
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
        )}

        {canDownload && (
          <div className="flex flex-col gap-1 border-t border-dashed border-[#b7a98c] pt-3">
            <p className="text-sm">
              {downloaded
                ? 'This game is saved on this phone and plays without a network.'
                : 'Save this game on the phone to play it without a network.'}
            </p>
            {downloaded ? (
              <WoodButton disabled={busy} onClick={onRemoveDownload}>
                Remove from this phone
              </WoodButton>
            ) : (
              <WoodButton
                disabled={busy || recordings.length === 0}
                onClick={onDownload}
              >
                Save on this phone
              </WoodButton>
            )}
          </div>
        )}

        {(access.create || access.update || access.delete) && (
          <div className="flex flex-col gap-2 border-t border-dashed border-[#b7a98c] pt-3">
            {access.create && (
              <label className="flex flex-col gap-1 font-bold">
                Add recordings
                <input
                  type="file"
                  multiple
                  accept={AUDIO_ACCEPT}
                  disabled={busy}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length > 0) onUpload(files);
                  }}
                />
              </label>
            )}
            {editing === 'game' ? (
              <RenameForm
                label="Game name"
                draft={draft}
                onDraft={setDraft}
                onSave={save}
              />
            ) : (
              (access.update || access.delete) && (
                <div className="grid grid-cols-2 gap-2">
                  {access.update && (
                    <WoodButton onClick={() => edit('game', name)}>
                      Rename game
                    </WoodButton>
                  )}
                  {access.delete && (
                    <WoodButton
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Delete the game "${name}"?`))
                          onDeleteGame();
                      }}
                    >
                      Delete game
                    </WoodButton>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="font-bold text-[#6d2130]">
            {error}
          </p>
        )}
      </PaperSheet>
    </>
  );
}

interface WoodButtonBackProps {
  onBack: () => void;
}

function WoodButtonBack({ onBack }: WoodButtonBackProps) {
  return (
    <WoodButton className="self-start pr-4 pl-2" onClick={onBack}>
      ‹ Games
    </WoodButton>
  );
}

interface SmallButtonProps {
  label: string;
  text: string;
  disabled?: boolean;
  onClick: () => void;
}

function SmallButton({ label, text, disabled, onClick }: SmallButtonProps) {
  return (
    <WoodButton
      className="min-h-11 min-w-11 px-0"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {text}
    </WoodButton>
  );
}

interface RenameFormProps {
  label: string;
  draft: string;
  onDraft: (text: string) => void;
  onSave: () => void;
}

function RenameForm({ label, draft, onDraft, onSave }: RenameFormProps) {
  return (
    <form
      className="flex w-full items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <label className="flex flex-1 flex-col gap-1 font-bold">
        {label}
        <Input
          value={draft}
          maxLength={100}
          onChange={(e) => onDraft(e.target.value)}
        />
      </label>
      <WoodButton type="submit">Save</WoodButton>
    </form>
  );
}
