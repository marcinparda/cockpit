import { useCallback, useEffect, useRef, useState } from 'react';

interface PlayerOptions {
  /** Number of recordings in the game being played. */
  count: number;
  /** The audio of recording `index`. */
  load: (index: number) => Promise<Blob>;
}

const UNPLAYABLE = 'This recording could not be played.';

/** Plays a game's recordings through one audio element: play, pause, next, previous, replay, and how far it got. */
export function useNarratorPlayer({ count, load }: PlayerOptions) {
  const [current, setCurrent] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Seconds played of the current recording. */
  const [position, setPosition] = useState(0);
  /** Length of the current recording as the audio reports it; null until it knows. */
  const [duration, setDuration] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);
  /** Bumped by every start, pause and stop, so a load or an end that was replaced does nothing. */
  const generation = useRef(0);
  /** The recording whose audio the element holds; null while none (or a stale one) is loaded. */
  const loaded = useRef<number | null>(null);
  const latest = useRef(load);
  latest.current = load;

  /** Follows how far the element got, and stops at the end of the recording. */
  const listen = useCallback((element: HTMLAudioElement, mine: number) => {
    element.onended = () => {
      if (mine === generation.current) setPlaying(false);
    };
    element.ontimeupdate = () => setPosition(element.currentTime);
    element.ondurationchange = () =>
      setDuration(Number.isFinite(element.duration) ? element.duration : null);
  }, []);

  const start = useCallback(
    async (index: number) => {
      const mine = ++generation.current;
      loaded.current = null;
      setCurrent(index);
      setPlaying(true);
      setError(null);
      setPosition(0);
      setDuration(null);
      try {
        const blob = await latest.current(index);
        if (mine !== generation.current) return;
        audio.current ??= new Audio();
        const element = audio.current;
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(blob);
        element.src = objectUrl.current;
        loaded.current = index;
        listen(element, mine);
        await element.play();
      } catch {
        if (mine !== generation.current) return;
        setPlaying(false);
        setError(UNPLAYABLE);
      }
    },
    [listen],
  );

  /** Stops playing, and cancels a recording that is still loading. */
  const pause = useCallback(() => {
    generation.current++;
    audio.current?.pause();
    setPlaying(false);
  }, []);

  /** Stops and forgets the position (a recording was deleted, or another game opened). */
  const reset = useCallback(() => {
    pause();
    setCurrent(null);
    setError(null);
    setPosition(0);
    setDuration(null);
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
      listen(element, mine);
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
      audio.current?.pause();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  return {
    current,
    playing,
    error,
    position,
    duration,
    play: (index: number) => void start(index),
    toggle,
    /** Before anything played the first recording counts as current, so next goes to the second. */
    next: () => void start(Math.min((current ?? 0) + 1, count - 1)),
    previous: () => current !== null && void start(Math.max(current - 1, 0)),
    replay: () => void start(current ?? 0),
    reset,
  };
}
