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
import { measureDuration } from './narrator/duration';
import { useNarratorPlayer } from './narrator/useNarratorPlayer';

const LOAD_FAILED_NOTICE =
  'The games could not be loaded. Check the connection and try again.';

export function NarratorPage() {
  const games = useNarratorGames();
  const access = useNarratorAccess();
  const [openId, setOpenId] = useState<string | null>(null);
  const list: NarratorGame[] = games.data ?? [];
  const game = list.find((g) => g.id === openId) ?? null;

  if (game) {
    return (
      <GameScreen
        key={game.id}
        game={game}
        access={access}
        onBack={() => setOpenId(null)}
      />
    );
  }
  return (
    <GamesScreen
      list={list}
      loading={games.isLoading}
      failed={games.isError}
      canCreate={access.create}
      onOpen={setOpenId}
    />
  );
}

interface GamesScreenProps {
  list: NarratorGame[];
  loading: boolean;
  /** The games could not be fetched. */
  failed: boolean;
  canCreate: boolean;
  onOpen: (gameId: string) => void;
}

function GamesScreen({
  list,
  loading,
  failed,
  canCreate,
  onOpen,
}: GamesScreenProps) {
  const { createGame } = useNarratorMutations();
  const items: NarratorGameItem[] = list.map((g) => ({
    id: g.id,
    name: g.name,
    recordingCount: g.recordings.length,
  }));
  return (
    <NarratorGamesView
      games={items}
      loading={loading}
      notice={failed ? LOAD_FAILED_NOTICE : null}
      error={createGame.isError ? apiErrorMessage(createGame.error) : null}
      canCreate={canCreate && !failed}
      onOpen={onOpen}
      onCreate={(name) => createGame.mutate(name)}
    />
  );
}

interface GameScreenProps {
  game: NarratorGame;
  access: NarratorAccess;
  onBack: () => void;
}

function GameScreen({ game, access, onBack }: GameScreenProps) {
  const mutations = useNarratorMutations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const player = useNarratorPlayer({
    count: game.recordings.length,
    load: async (index) =>
      (await fetchRecordingAudio(game.id, game.recordings[index].id)).blob(),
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
      busy={busy}
      error={error ?? player.error}
      access={access}
      onBack={onBack}
      onPlay={player.play}
      onToggle={player.toggle}
      onPrevious={player.previous}
      onNext={player.next}
      onReplay={player.replay}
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
          onBack();
        })
      }
    />
  );
}
