import { Switch } from '@cockpit-app/shared-react-ui';
import { environments } from '@cockpit-app/shared-utils';
import { PaperSheet, TableTab } from './table/PaperSheet';
import { WoodAnchor } from './table/WoodButton';

interface SettingsViewProps {
  soundOn: boolean;
  onSoundChange: (soundOn: boolean) => void;
  version: string;
}

/** A paper sheet with the sound switch, the version and the way back to Cockpit. */
export function SettingsView({
  soundOn,
  onSoundChange,
  version,
}: SettingsViewProps) {
  return (
    <>
      <TableTab />
      <PaperSheet title="Settings">
        <div className="flex min-h-11 items-center justify-between gap-3 border-b border-dashed border-[#b7a98c] pb-3">
          <span id="sound-label">Sound</span>
          <Switch
            checked={soundOn}
            aria-labelledby="sound-label"
            onCheckedChange={onSoundChange}
          />
        </div>
        <p className="text-sm">Version {version}</p>
        <WoodAnchor href={environments.cockpitUrl}>Cockpit</WoodAnchor>
      </PaperSheet>
    </>
  );
}
