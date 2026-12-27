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
  /** Bumped by every start and stop, so a slow load that was replaced never plays. */
  const generation = useRef(0);
  const latest = useRef({ count, load, playAll, pauseSeconds });
  latest.current = { count, load, playAll, pauseSeconds };

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const start = useCallback(async (index: number) => {
    const mine = ++generation.current;
    clearTimer();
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
      element.onended = () => {
        if (mine !== generation.current) return;
        const {
          count: total,
          playAll: all,
          pauseSeconds: wait,
        } = latest.current;
        if (all && index + 1 < total) {
          timer.current = setTimeout(() => void start(index + 1), wait * 1000);
        } else {
          setPlaying(false);
        }
      };
      await element.play();
    } catch {
      if (mine !== generation.current) return;
      setPlaying(false);
      setError('This recording could not be played.');
    }
  }, []);

  const pause = useCallback(() => {
    clearTimer();
    audio.current?.pause();
    setPlaying(false);
  }, []);

  /** Stops and forgets the position (a recording was deleted, or another game opened). */
  const reset = useCallback(() => {
    generation.current++;
    pause();
    setCurrent(null);
    setError(null);
  }, [pause]);

  const toggle = useCallback(() => {
    if (current === null) void start(0);
    else if (playing) pause();
    else {
      setPlaying(true);
      void audio.current?.play().catch(() => setPlaying(false));
    }
  }, [current, playing, start, pause]);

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
