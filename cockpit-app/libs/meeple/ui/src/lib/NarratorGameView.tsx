import { useState, type ReactNode } from 'react';
import { ChevronLeft, Upload } from 'lucide-react';
import { Input } from '@cockpit-app/shared-react-ui';
import { cn } from '@cockpit-app/shared-utils';
import { NarratorControls } from './narrator/NarratorControls';
import {
  RecordingList,
  type NarratorRecordingItem,
} from './narrator/RecordingList';
import { PaperSheet } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';
import { woodClass } from './table/woodStyles';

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
  /** Seconds played of the current recording. */
  position: number;
  /** Its length as the audio reports it; null until known (the stored length is used then). */
  duration: number | null;
  downloaded: boolean;
  /** Whether "Save on this phone" is offered: the browser can save, and the User manages the games. */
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
  onDownload: () => void;
  onRemoveDownload: () => void;
  onUpload: (files: File[]) => void;
  onRenameRecording: (index: number, name: string) => void;
  onReorderRecordings: (ids: string[]) => void;
  onDeleteRecording: (index: number) => void;
  onRenameGame: (name: string) => void;
  onDeleteGame: () => void;
}

/** The picker's filter: audio types plus the extensions some phones send untyped. */
const AUDIO_ACCEPT =
  'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.webm,.flac,.mp4,.3gp';

/** One game: play its recordings in order; with the rights, also manage them. */
export function NarratorGameView({
  name,
  recordings,
  current,
  playing,
  position,
  duration,
  downloaded,
  canDownload,
  busy,
  error,
  access,
  onBack,
  onDeleteGame,
  onDeleteRecording,
  onDownload,
  onNext,
  onPlay,
  onPrevious,
  onRemoveDownload,
  onRenameGame,
  onRenameRecording,
  onReorderRecordings,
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

  const shown = current ?? 0;
  const recording = recordings[shown];
  const renameForm = (
    <RenameForm
      label={editing === 'game' ? 'Game name' : 'Recording name'}
      draft={draft}
      onDraft={setDraft}
      onSave={save}
    />
  );

  return (
    <>
      <WoodButton className="self-start pr-4 pl-2" onClick={onBack}>
        <ChevronLeft aria-hidden className="size-5" /> Games
      </WoodButton>
      <PaperSheet>
        <header className="flex flex-col gap-1">
          <h1 className="text-lg leading-tight font-bold">{name}</h1>
          {recording ? (
            <>
              <p>
                Recording {shown + 1} of {recordings.length}
              </p>
              <p className="font-serif text-4xl leading-tight font-bold break-words text-[#6d2130]">
                {recording.name}
              </p>
            </>
          ) : (
            <p>No recordings in this game yet.</p>
          )}
          <p aria-live="polite" className="sr-only">
            {current !== null && recording
              ? `${playing ? 'Playing' : 'Paused'}: ${recording.name}`
              : ''}
          </p>
        </header>

        {recording && (
          <NarratorControls
            index={shown}
            count={recordings.length}
            started={current !== null}
            playing={playing}
            position={current === null ? 0 : position}
            duration={
              (current !== null ? duration : null) ?? recording.durationSeconds
            }
            onToggle={onToggle}
            onPrevious={onPrevious}
            onNext={onNext}
            onReplay={onReplay}
          />
        )}

        {recordings.length > 0 && (
          <RecordingList
            recordings={recordings}
            current={shown}
            access={access}
            busy={busy}
            renaming={typeof editing === 'number' ? editing : null}
            renameForm={renameForm}
            onPlay={onPlay}
            onRename={(index) => edit(index, recordings[index].name)}
            onReorder={onReorderRecordings}
            onDelete={onDeleteRecording}
          />
        )}

        {canDownload && (
          <Section>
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
          </Section>
        )}

        {(access.create || access.update || access.delete) && (
          <Section>
            {access.create && (
              <label
                className={cn(
                  woodClass,
                  'cursor-pointer focus-within:ring-4 focus-within:ring-[#6d2130]/40',
                  busy && 'pointer-events-none opacity-50',
                )}
              >
                <Upload aria-hidden className="size-5" />
                Add recordings
                <input
                  type="file"
                  multiple
                  accept={AUDIO_ACCEPT}
                  disabled={busy}
                  className="sr-only"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length > 0) onUpload(files);
                  }}
                />
              </label>
            )}
            {editing === 'game'
              ? renameForm
              : (access.update || access.delete) && (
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
                )}
          </Section>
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

interface SectionProps {
  children: ReactNode;
}

/** A part of the sheet below the list, set off by a dashed line. */
function Section({ children }: SectionProps) {
  return (
    <div className="flex flex-col gap-2 border-t border-dashed border-[#b7a98c] pt-3">
      {children}
    </div>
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
