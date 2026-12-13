import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import {
  Button,
  TabBar,
  TabPanel,
  type TabBarItem,
} from '@cockpit-app/shared-react-ui';
import type { CVData, SectionKey, Preset } from '@cockpit-app/cv-util';
import { PresetDropdown } from '../presets/PresetDropdown';
import { TOUCH_BUTTON_CLASS, TOUCH_TABS_CLASS } from '../touch';
import { PanelHeader } from './PanelHeader';
import { HeaderEditor } from './sections/HeaderEditor';
import { SummaryEditor } from './sections/SummaryEditor';
import { SkillsEditor } from './sections/SkillsEditor';
import { AchievementsEditor } from './sections/AchievementsEditor';
import { ExperienceEditor } from './sections/ExperienceEditor';
import { EducationEditor } from './sections/EducationEditor';
import { PersonalProjectsEditor } from './sections/PersonalProjectsEditor';
import { CoursesEditor } from './sections/CoursesEditor';

export interface CVEditorPanelProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
  resetToDefault: () => void;
  saveToApi: () => void;
  isSaving: boolean;
  /** The last save failed: a generic message shows, never the API's detail. */
  saveFailed?: boolean;
  markDirty: (section: SectionKey) => void;
  presets: Preset[];
  selectedPresetId: string;
  isDirty: boolean;
  onSelectPreset: (id: string) => void;
  onCreatePreset: () => void;
  onArchivePreset: (id: string) => void;
}

const SAVE_FAILED_MESSAGE = "Couldn't save the CV. Please try again.";

const TABS: readonly TabBarItem<SectionKey>[] = [
  { id: 'header', label: 'Header' },
  { id: 'summary', label: 'Summary' },
  { id: 'skills', label: 'Skills' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'experience', label: 'Experience' },
  { id: 'education', label: 'Education' },
  { id: 'projects', label: 'Projects' },
  { id: 'courses', label: 'Courses' },
];

export function CVEditorPanel({
  cvData,
  setCVData,
  resetToDefault,
  saveToApi,
  isSaving,
  saveFailed = false,
  markDirty,
  presets,
  selectedPresetId,
  isDirty,
  onSelectPreset,
  onCreatePreset,
  onArchivePreset,
}: CVEditorPanelProps) {
  const [activeTab, setActiveTab] = useState<SectionKey>('header');

  function sectionSetter(section: SectionKey) {
    return (data: CVData) => {
      setCVData(data);
      markDirty(section);
    };
  }

  return (
    <div className="bg-background flex h-full flex-col">
      <PanelHeader
        title="CV Editor"
        titleAddon={
          <PresetDropdown
            presets={presets}
            selectedPresetId={selectedPresetId}
            isDirty={isDirty}
            onSelect={onSelectPreset}
            onCreateNew={onCreatePreset}
            onArchive={onArchivePreset}
          />
        }
        actions={
          <>
            <Button
              size="sm"
              onClick={saveToApi}
              disabled={isSaving}
              className={TOUCH_BUTTON_CLASS}
            >
              <Save aria-hidden />
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={resetToDefault}
              className={TOUCH_BUTTON_CLASS}
            >
              <RotateCcw aria-hidden />
              Reset
            </Button>
          </>
        }
      />

      {saveFailed && (
        <p
          role="alert"
          className="text-destructive border-border border-b px-4 py-2 text-sm md:px-6"
        >
          {SAVE_FAILED_MESSAGE}
        </p>
      )}

      <TabBar
        idBase="cv-sections"
        tabs={TABS}
        value={activeTab}
        onChange={setActiveTab}
        className={`overflow-x-auto [&>button]:px-3 [&>button]:whitespace-nowrap ${TOUCH_TABS_CLASS}`}
      />

      <TabPanel
        idBase="cv-sections"
        value={activeTab}
        className="flex-1 overflow-y-auto p-4 md:p-6"
      >
        {activeTab === 'header' && (
          <HeaderEditor cvData={cvData} setCVData={sectionSetter('header')} />
        )}
        {activeTab === 'summary' && (
          <SummaryEditor cvData={cvData} setCVData={sectionSetter('summary')} />
        )}
        {activeTab === 'skills' && (
          <SkillsEditor cvData={cvData} setCVData={sectionSetter('skills')} />
        )}
        {activeTab === 'achievements' && (
          <AchievementsEditor
            cvData={cvData}
            setCVData={sectionSetter('achievements')}
          />
        )}
        {activeTab === 'experience' && (
          <ExperienceEditor
            cvData={cvData}
            setCVData={sectionSetter('experience')}
          />
        )}
        {activeTab === 'education' && (
          <EducationEditor
            cvData={cvData}
            setCVData={sectionSetter('education')}
          />
        )}
        {activeTab === 'projects' && (
          <PersonalProjectsEditor
            cvData={cvData}
            setCVData={sectionSetter('projects')}
          />
        )}
        {activeTab === 'courses' && (
          <CoursesEditor cvData={cvData} setCVData={sectionSetter('courses')} />
        )}
      </TabPanel>
    </div>
  );
}
