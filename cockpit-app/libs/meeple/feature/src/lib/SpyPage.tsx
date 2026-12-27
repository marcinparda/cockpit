import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SPY_SETUP,
  SpyDiscussionView,
  SpyPassView,
  SpyRevealView,
  SpyRoleView,
  SpySetupView,
} from '@cockpit-app/meeple-ui';
import { startRound, type SpyRound, type SpyStored } from './spy/round';
import { DEFAULT_CATEGORIES, readSpy, writeSpy } from './spy/storage';
import { CATEGORIES } from './spy/words';
import { ring, unlockSound } from './timer/ring';
import { useSettings } from './useSettings';

export function SpyPage() {
  const { soundOn } = useSettings();
  const [stored, setStored] = useState<SpyStored>(readSpy);
  // Whether the player holding the phone has opened their step. Never stored: reopening
  // the App lands on the pass step, so a role is never on screen after a reload.
  const [viewing, setViewing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const rung = useRef(
    stored.round?.endsAt != null && stored.round.endsAt <= Date.now(),
  );
  const round = stored.round;
  const endsAt = round?.phase === 'discuss' ? round.endsAt : null;

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);

  useEffect(() => {
    if (endsAt !== null && now >= endsAt && !rung.current) {
      rung.current = true;
      if (soundOn) ring();
    }
  }, [now, endsAt, soundOn]);

  function save(next: SpyStored) {
    setStored(next);
    writeSpy(next);
  }

  function begin(setup: NonNullable<SpyStored['setup']>) {
    unlockSound();
    const started = startRound(setup, stored.used, Math.random, Date.now());
    rung.current = false;
    setViewing(false);
    save({ setup, round: started.round, used: started.used });
  }

  function update(change: Partial<SpyRound>) {
    if (round) save({ ...stored, round: { ...round, ...change } });
  }

  if (!round) {
    return (
      <SpySetupView
        initial={
          stored.setup ?? {
            ...DEFAULT_SPY_SETUP,
            categories: DEFAULT_CATEGORIES,
          }
        }
        categories={CATEGORIES}
        onStart={begin}
      />
    );
  }

  const { setup } = round;

  if (round.phase === 'reveal') {
    return (
      <SpyRevealView
        word={round.word}
        category={round.category}
        spies={round.spies}
        onNewRound={() => begin(setup)}
        onChangeSettings={() => save({ ...stored, round: null })}
      />
    );
  }

  if (round.phase === 'discuss') {
    return (
      <SpyDiscussionView
        starter={round.starter}
        leftMs={round.endsAt === null ? null : round.endsAt - now}
        onReveal={() => update({ phase: 'reveal' })}
      />
    );
  }

  if (!viewing) {
    return <SpyPassView player={round.turn} onReady={() => setViewing(true)} />;
  }

  const isSpy = round.spies.includes(round.turn);
  const isLast = round.turn === setup.players - 1;
  return (
    <SpyRoleView
      key={round.turn}
      player={round.turn}
      word={isSpy ? null : round.word}
      hint={setup.hint ? round.category : null}
      isLast={isLast}
      onDone={() => {
        setViewing(false);
        if (!isLast) return update({ turn: round.turn + 1 });
        const at = Date.now();
        rung.current = false;
        setNow(at);
        update({
          phase: 'discuss',
          turn: 0,
          endsAt: setup.timerMinutes ? at + setup.timerMinutes * 60_000 : null,
        });
      }}
    />
  );
}
