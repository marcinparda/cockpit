import {
  TimerPlayView,
  TimerSetupView,
  TimerSummaryView,
} from '@cockpit-app/meeple-ui';
import {
  canUndo,
  currentTurnMs,
  isPaused,
  playerTotalMs,
  summarize,
} from './timer/game';
import { ring, unlockSound } from './timer/ring';
import { useTurnTimer } from './timer/useTurnTimer';
import { useWakeLock } from './timer/useWakeLock';
import { useSettings } from './useSettings';

export function TurnTimerPage() {
  const { soundOn } = useSettings();
  const timer = useTurnTimer(() => {
    if (soundOn) ring();
  });
  const { state, now } = timer;
  useWakeLock(!!state && !state.finished);

  if (!state)
    return (
      <TimerSetupView
        onStart={(setup) => {
          unlockSound();
          timer.start(setup);
        }}
      />
    );

  if (state.finished) {
    return <TimerSummaryView rows={summarize(state)} onNewGame={timer.reset} />;
  }

  return (
    <TimerPlayView
      cards={state.players.map((p, i) => ({
        ...p,
        totalMs: playerTotalMs(state, i, now),
      }))}
      active={state.current}
      paused={isPaused(state)}
      limitMs={state.limitMs}
      turnMs={currentTurnMs(state, now)}
      canUndo={canUndo(state)}
      onTap={() => {
        unlockSound();
        timer.endTurn();
      }}
      onPause={timer.pause}
      onResume={timer.resume}
      onUndo={timer.undo}
      onSkip={timer.skip}
      onEnd={timer.finish}
    />
  );
}
