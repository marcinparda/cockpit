/** How long to wait for the browser to read a file's length before giving up. */
const MEASURE_TIMEOUT_MS = 5000;

/**
 * The length of an audio file in seconds, read by the browser before uploading it; null when
 * it cannot tell (an unknown format, or a recording whose header gives no length).
 */
export function measureDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    const finish = (seconds: number | null) => {
      clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => finish(null), MEASURE_TIMEOUT_MS);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () =>
      finish(
        Number.isFinite(audio.duration) && audio.duration > 0
          ? audio.duration
          : null,
      );
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}
