import { useState } from 'react';
import { Input } from '@cockpit-app/shared-react-ui';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodButton } from './table/WoodButton';

export interface NarratorGameItem {
  id: string;
  name: string;
  recordingCount: number;
  /** Saved on the phone, so it plays without a network. */
  downloaded: boolean;
}

interface NarratorGamesViewProps {
  games: NarratorGameItem[];
  loading: boolean;
  /** Said when the games shown are only those saved on the phone. */
  notice: string | null;
  error: string | null;
  /** Whether the User may create games (shows the form). */
  canManage: boolean;
  onOpen: (gameId: string) => void;
  onCreate: (name: string) => void;
}

/** The Narrator's games: open one to play it; the owner can also add a game. */
export function NarratorGamesView({
  games,
  loading,
  notice,
  error,
  canManage,
  onOpen,
  onCreate,
}: NarratorGamesViewProps) {
  const [name, setName] = useState('');

  return (
    <>
      <TableTab />
      <PaperSheet title="Narrator">
        {notice && <p className="text-sm">{notice}</p>}
        {loading ? (
          <p>Loading the games…</p>
        ) : games.length === 0 ? (
          <p>No games yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {games.map((game) => (
              <li key={game.id}>
                <WoodButton
                  className="w-full justify-between"
                  onClick={() => onOpen(game.id)}
                >
                  <span>{game.name}</span>
                  <span className="text-sm font-bold">
                    {game.recordingCount} ·{' '}
                    {game.downloaded ? 'On this phone' : 'Online'}
                  </span>
                </WoodButton>
              </li>
            ))}
          </ul>
        )}
        {canManage && (
          <form
            className="flex flex-col gap-2 border-t border-dashed border-[#b7a98c] pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (name.trim()) {
                onCreate(name.trim());
                setName('');
              }
            }}
          >
            <label className="flex flex-col gap-1 font-bold">
              New game
              <Input
                value={name}
                maxLength={100}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <WoodButton type="submit" disabled={!name.trim()}>
              Add game
            </WoodButton>
          </form>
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
