import { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { Button } from '@cockpit-app/shared-react-ui';
import type { CVData, SectionKey, Preset } from '@cockpit-app/cv-util';
import { PresetDropdown } from '../presets/PresetDropdown';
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
  markDirty: (section: SectionKey) => void;
  presets: Preset[];
  selectedPresetId: string;
  isDirty: boolean;
  onSelectPreset: (id: string) => void;
  onCreatePreset: () => void;
  onArchivePreset: (id: string) => void;
}

const TABS: { id: SectionKey; label: string }[] = [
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
            <Button size="sm" onClick={saveToApi} disabled={isSaving}>
              <Save aria-hidden />
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button variant="outline" size="sm" onClick={resetToDefault}>
              <RotateCcw aria-hidden />
              Reset
            </Button>
          </>
        }
      />

      <div
        role="tablist"
        aria-label="CV sections"
        className="border-border flex overflow-x-auto border-b"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`border-b-2 px-6 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'border-primary text-foreground'
                : 'text-muted-foreground hover:text-foreground border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex-1 overflow-y-auto p-6">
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
      </div>
    </div>
  );
}
