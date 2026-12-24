import { useCallback, useState } from 'react';

const KEY = 'meeple.settings';

function readSoundOn(): boolean {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return stored.soundOn !== false;
  } catch {
    return true;
  }
}

/** Meeple's settings, kept on the phone (no API): sound is on until the User turns it off. */
export function useSettings() {
  const [soundOn, setSound] = useState(readSoundOn);

  const setSoundOn = useCallback((value: boolean) => {
    setSound(value);
    localStorage.setItem(KEY, JSON.stringify({ soundOn: value }));
  }, []);

  return { soundOn, setSoundOn };
}
