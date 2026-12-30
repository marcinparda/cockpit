import { useState } from 'react';
import {
  NarratorGameView,
  NarratorGamesView,
  type NarratorAccess,
  type NarratorGameItem,
} from '@cockpit-app/meeple-ui';
import {
  apiErrorMessage,
  fetchRecordingAudio,
  useNarratorAccess,
  useNarratorGames,
  useNarratorMutations,
  type NarratorGame,
} from '@cockpit-app/meeple-data-access';
import {
  canDownload,
  downloadGame,
  loadAudio,
  readDownloaded,
  removeDownload,
} from './narrator/offline';
import { measureDuration } from './narrator/duration';
import { useNarratorPlayer } from './narrator/useNarratorPlayer';

const OFFLINE_NOTICE =
  'No connection: these are the games saved on this phone.';
const READ_ONLY: NarratorAccess = {
  create: false,
  update: false,
  delete: false,
};

export function NarratorPage() {
  const games = useNarratorGames();
  const access = useNarratorAccess();
  const [saved, setSaved] = useState(readDownloaded);
  const [openId, setOpenId] = useState<string | null>(null);
  const online = !games.isError;
  const list: NarratorGame[] = games.data ?? (games.isError ? saved : []);
  const game = list.find((g) => g.id === openId) ?? null;

  if (game) {
    return (
      <GameScreen
        key={game.id}
        game={game}
        access={online ? access : READ_ONLY}
        canSave={access.create || access.update || access.delete}
        isSaved={saved.some((g) => g.id === game.id)}
        onSavedChange={setSaved}
        onBack={() => setOpenId(null)}
      />
    );
  }
  return (
    <GamesScreen
      list={list}
      saved={saved}
      loading={games.isLoading}
      offline={!online}
      canCreate={access.create}
      onOpen={setOpenId}
    />
  );
}

interface GamesScreenProps {
  list: NarratorGame[];
  saved: NarratorGame[];
  loading: boolean;
  /** The games could not be fetched, so the list shows the ones saved on the phone. */
  offline: boolean;
  canCreate: boolean;
  onOpen: (gameId: string) => void;
}

function GamesScreen({
  list,
  saved,
  loading,
  offline,
  canCreate,
  onOpen,
}: GamesScreenProps) {
  const { createGame } = useNarratorMutations();
  const items: NarratorGameItem[] = list.map((g) => ({
    id: g.id,
    name: g.name,
    recordingCount: g.recordings.length,
    downloaded: saved.some((s) => s.id === g.id),
  }));
  return (
    <NarratorGamesView
      games={items}
      loading={loading}
      notice={offline ? OFFLINE_NOTICE : null}
      error={createGame.isError ? apiErrorMessage(createGame.error) : null}
      canCreate={canCreate && !offline}
      onOpen={onOpen}
      onCreate={(name) => createGame.mutate(name)}
    />
  );
}

interface GameScreenProps {
  game: NarratorGame;
  access: NarratorAccess;
  /** Saving games on the phone is for the Users who manage them. */
  canSave: boolean;
  isSaved: boolean;
  onSavedChange: (games: NarratorGame[]) => void;
  onBack: () => void;
}

function GameScreen({
  game,
  access,
  canSave,
  isSaved,
  onSavedChange,
  onBack,
}: GameScreenProps) {
  const mutations = useNarratorMutations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const player = useNarratorPlayer({
    count: game.recordings.length,
    load: (index) =>
      loadAudio(game.id, game.recordings[index], fetchRecordingAudio),
  });

  /** Runs one change, shows its failure and stays disabled meanwhile. */
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(apiErrorMessage(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: File[]) {
    await run(async () => {
      for (const file of files) {
        try {
          await mutations.uploadRecording.mutateAsync({
            gameId: game.id,
            file,
            durationSeconds: await measureDuration(file),
          });
        } catch (failure) {
          throw new Error(`${file.name}: ${apiErrorMessage(failure)}`);
        }
      }
    });
  }

  function reorder(ids: string[]) {
    player.reset();
    void run(() =>
      mutations.reorderRecordings.mutateAsync({
        gameId: game.id,
        recordingIds: ids,
      }),
    );
  }

  return (
    <NarratorGameView
      name={game.name}
      recordings={game.recordings.map((r) => ({
        id: r.id,
        name: r.name,
        durationSeconds: r.duration_seconds,
      }))}
      current={player.current}
      playing={player.playing}
      position={player.position}
      duration={player.duration}
      downloaded={isSaved}
      canDownload={canSave && canDownload()}
      busy={busy}
      error={error ?? player.error}
      access={access}
      onBack={onBack}
      onPlay={player.play}
      onToggle={player.toggle}
      onPrevious={player.previous}
      onNext={player.next}
      onReplay={player.replay}
      onDownload={() =>
        void run(async () =>
          onSavedChange(await downloadGame(game, fetchRecordingAudio)),
        )
      }
      onRemoveDownload={() =>
        void run(async () => onSavedChange(await removeDownload(game)))
      }
      onUpload={(files) => void upload(files)}
      onRenameRecording={(index, name) =>
        void run(() =>
          mutations.renameRecording.mutateAsync({
            gameId: game.id,
            recordingId: game.recordings[index].id,
            name,
          }),
        )
      }
      onReorderRecordings={reorder}
      onDeleteRecording={(index) => {
        player.reset();
        void run(() =>
          mutations.deleteRecording.mutateAsync({
            gameId: game.id,
            recordingId: game.recordings[index].id,
          }),
        );
      }}
      onRenameGame={(name) =>
        void run(() =>
          mutations.renameGame.mutateAsync({ gameId: game.id, name }),
        )
      }
      onDeleteGame={() =>
        void run(async () => {
          await mutations.deleteGame.mutateAsync(game.id);
          if (isSaved) onSavedChange(await removeDownload(game));
          onBack();
        })
      }
    />
  );
}
