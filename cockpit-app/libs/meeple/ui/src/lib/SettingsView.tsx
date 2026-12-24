import { Switch } from '@cockpit-app/shared-react-ui';

interface SettingsViewProps {
  soundOn: boolean;
  onSoundChange: (soundOn: boolean) => void;
  version: string;
}

export function SettingsView({
  soundOn,
  onSoundChange,
  version,
}: SettingsViewProps) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span id="sound-label">Sound</span>
        <Switch
          checked={soundOn}
          aria-labelledby="sound-label"
          onCheckedChange={onSoundChange}
        />
      </div>
      <p className="text-muted-foreground text-sm">Version {version}</p>
    </div>
  );
}
