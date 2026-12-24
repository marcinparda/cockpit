let context: AudioContext | undefined;

function audioContext(): AudioContext | undefined {
  if (context) return context;
  const AudioContextClass =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  context = AudioContextClass ? new AudioContextClass() : undefined;
  return context;
}

/**
 * Call from a tap: browsers only let a page make sound after a gesture, and the limit
 * runs out on a timer, so the audio context is created and resumed on the taps before.
 */
export function unlockSound() {
  try {
    void audioContext()?.resume();
  } catch {
    // No sound is not worth breaking a game for.
  }
}

/** One short beep, for a turn that ran past its limit. Silent when the browser can't play it. */
export function ring() {
  try {
    const ctx = audioContext();
    if (!ctx) return;
    void ctx.resume();
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = 880;
    oscillator.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.6);
  } catch {
    // No sound is not worth breaking a game for.
  }
}
