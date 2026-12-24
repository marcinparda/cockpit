import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/** Keeps the screen on while `active`, where the browser supports it. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    const wakeLock = (
      navigator as unknown as {
        wakeLock?: {
          request: (type: 'screen') => Promise<WakeLockSentinelLike>;
        };
      }
    ).wakeLock;
    if (!active || !wakeLock) return;

    let lock: WakeLockSentinelLike | undefined;
    let cancelled = false;
    const request = () => {
      wakeLock
        .request('screen')
        .then((sentinel) => {
          if (cancelled) void sentinel.release();
          else lock = sentinel;
        })
        .catch(() => undefined);
    };
    // The browser drops the lock when the page is hidden: ask again when it is back.
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };
    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [active]);
}
