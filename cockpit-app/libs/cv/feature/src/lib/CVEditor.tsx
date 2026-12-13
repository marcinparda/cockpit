import { useState } from 'react';
import { useCVData, usePresets } from '@cockpit-app/cv-data-access';
import {
  CVEditorPanel,
  LazyCVPreview,
  EditorLayout,
  NewPresetModal,
  UnsavedChangesDialog,
} from '@cockpit-app/cv-ui';
import type { Preset } from '@cockpit-app/cv-util';

/**
 * CV editor: section editors and live preview, side by side on a desktop and
 * as Edit / Preview tabs on a phone. Fills its parent.
 */
export function CVEditor() {
  const {
    presets,
    selectedPresetId,
    isLoading: presetsLoading,
    selectPreset,
    createPreset,
    archivePreset,
  } = usePresets();

  const {
    cvData,
    setCVData,
    resetToDefault,
    saveToApi,
    isSaving,
    saveFailed,
    isLoading,
    markDirty,
    isDirty,
    clearDirty,
  } = useCVData(selectedPresetId);

  const [pendingPresetId, setPendingPresetId] = useState<string | null>(null);
  const [isUnsavedDialogOpen, setIsUnsavedDialogOpen] = useState(false);
  const [isNewPresetModalOpen, setIsNewPresetModalOpen] = useState(false);

  function handleSelectPreset(id: string) {
    if (isDirty) {
      setPendingPresetId(id);
      setIsUnsavedDialogOpen(true);
    } else {
      selectPreset(id);
    }
  }

  function handleDiscardAndSwitch() {
    if (pendingPresetId) {
      clearDirty();
      selectPreset(pendingPresetId);
    }
    setPendingPresetId(null);
    setIsUnsavedDialogOpen(false);
  }

  function handleCancelSwitch() {
    setPendingPresetId(null);
    setIsUnsavedDialogOpen(false);
  }

  async function handleCreatePreset(label: string, description?: string) {
    const newPreset: Preset = await createPreset(label, description);
    selectPreset(newPreset.id);
    setIsNewPresetModalOpen(false);
  }

  const pendingPresetLabel =
    pendingPresetId === 'base'
      ? 'Base'
      : (presets.find((p) => p.id === pendingPresetId)?.label ??
        pendingPresetId ??
        '');

  if (isLoading || presetsLoading) {
    return (
      <div className="bg-background flex h-full w-full items-center justify-center">
        <div className="text-muted-foreground text-sm">Loading...</div>
      </div>
    );
  }

  return (
    <div className="bg-background h-full w-full">
      <EditorLayout
        editor={
          <CVEditorPanel
            cvData={cvData}
            setCVData={setCVData}
            resetToDefault={resetToDefault}
            saveToApi={saveToApi}
            isSaving={isSaving}
            saveFailed={saveFailed}
            markDirty={markDirty}
            presets={presets}
            selectedPresetId={selectedPresetId}
            isDirty={isDirty}
            onSelectPreset={handleSelectPreset}
            onCreatePreset={() => setIsNewPresetModalOpen(true)}
            onArchivePreset={archivePreset}
          />
        }
        preview={<LazyCVPreview cvData={cvData} presetId={selectedPresetId} />}
      />

      <UnsavedChangesDialog
        isOpen={isUnsavedDialogOpen}
        targetPresetLabel={pendingPresetLabel}
        onConfirm={handleDiscardAndSwitch}
        onCancel={handleCancelSwitch}
      />

      <NewPresetModal
        isOpen={isNewPresetModalOpen}
        existingSlugs={presets.map((p) => p.id)}
        onClose={() => setIsNewPresetModalOpen(false)}
        onConfirm={handleCreatePreset}
      />
    </div>
  );
}
