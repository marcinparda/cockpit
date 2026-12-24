import { SettingsView } from '@cockpit-app/meeple-ui';
import { useSettings } from './useSettings';

/** Set at build time (`define` in the App's `vite.config.mts`). */
declare const __APP_VERSION__: string;

export function SettingsPage() {
  const { soundOn, setSoundOn } = useSettings();
  return (
    <SettingsView
      soundOn={soundOn}
      onSoundChange={setSoundOn}
      version={__APP_VERSION__}
    />
  );
}
