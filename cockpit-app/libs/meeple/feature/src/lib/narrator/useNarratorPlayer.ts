import { useCallback, useEffect, useRef, useState } from 'react';

interface PlayerOptions {
  /** Number of recordings in the game being played. */
  count: number;
  /** The audio of recording `index`. */
  load: (index: number) => Promise<Blob>;
  /** Play the next recording after one ends. */
  playAll: boolean;
  /** Seconds of silence before the next recording in play-all mode. */
  pauseSeconds: number;
}

/** Plays a game's recordings through one audio element: play, pause, next, previous, replay, play all. */
const UNPLAYABLE = 'This recording could not be played.';

export function useNarratorPlayer({
  count,
  load,
  playAll,
  pauseSeconds,
}: PlayerOptions) {
  const [current, setCurrent] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Bumped by every start, pause and stop, so a load or an end that was replaced does nothing. */
  const generation = useRef(0);
  /** The recording whose audio the element holds; null while none (or a stale one) is loaded. */
  const loaded = useRef<number | null>(null);
  const latest = useRef({ count, load, playAll, pauseSeconds });
  latest.current = { count, load, playAll, pauseSeconds };
  /** `start`, for the end handler that `start` itself installs. */
  const startRef = useRef<((index: number) => Promise<void>) | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** At the end of recording `index`: the next one in play-all mode, else stop. */
  const listen = useCallback(
    (element: HTMLAudioElement, index: number, mine: number) => {
      element.onended = () => {
        if (mine !== generation.current) return;
        const {
          count: total,
          playAll: all,
          pauseSeconds: wait,
        } = latest.current;
        if (all && index + 1 < total) {
          timer.current = setTimeout(
            () => void startRef.current?.(index + 1),
            wait * 1000,
          );
        } else {
          setPlaying(false);
        }
      };
    },
    [],
  );

  const start = useCallback(
    async (index: number) => {
      const mine = ++generation.current;
      clearTimer();
      loaded.current = null;
      setCurrent(index);
      setPlaying(true);
      setError(null);
      try {
        const blob = await latest.current.load(index);
        if (mine !== generation.current) return;
        audio.current ??= new Audio();
        const element = audio.current;
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(blob);
        element.src = objectUrl.current;
        loaded.current = index;
        listen(element, index, mine);
        await element.play();
      } catch {
        if (mine !== generation.current) return;
        setPlaying(false);
        setError(UNPLAYABLE);
      }
    },
    [listen],
  );
  startRef.current = start;

  /** Stops playing, and cancels a recording that is still loading. */
  const pause = useCallback(() => {
    generation.current++;
    clearTimer();
    audio.current?.pause();
    setPlaying(false);
  }, []);

  /** Stops and forgets the position (a recording was deleted, or another game opened). */
  const reset = useCallback(() => {
    pause();
    setCurrent(null);
    setError(null);
  }, [pause]);

  /** Carries on with the loaded recording; one that never loaded is loaded again. */
  const resume = useCallback(
    (index: number) => {
      const element = audio.current;
      if (loaded.current !== index || !element) {
        void start(index);
        return;
      }
      const mine = ++generation.current;
      listen(element, index, mine);
      setError(null);
      element.play().then(
        () => {
          if (mine === generation.current) setPlaying(true);
        },
        () => {
          if (mine !== generation.current) return;
          setPlaying(false);
          setError(UNPLAYABLE);
        },
      );
    },
    [listen, start],
  );

  const toggle = useCallback(() => {
    if (current === null) void start(0);
    else if (playing) pause();
    else resume(current);
  }, [current, playing, start, pause, resume]);

  useEffect(
    () => () => {
      generation.current++;
      clearTimer();
      audio.current?.pause();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  return {
    current,
    playing,
    error,
    play: (index: number) => void start(index),
    toggle,
    next: () =>
      current !== null && void start(Math.min(current + 1, count - 1)),
    previous: () => current !== null && void start(Math.max(current - 1, 0)),
    replay: () => void start(current ?? 0),
    reset,
  };
}
