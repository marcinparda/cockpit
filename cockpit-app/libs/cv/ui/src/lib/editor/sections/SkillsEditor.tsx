import { Input } from '@cockpit-app/shared-react-ui';
import type { CVData } from '@cockpit-app/cv-util';
import { TOUCH_DEFAULT_CLASS } from '../../touch';
import { AddButton, RemoveButton } from './SectionControls';
import { SortableItem, SortableList } from './SortableList';

interface SkillsEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

export function SkillsEditor({ cvData, setCVData }: SkillsEditorProps) {
  function updateSkill(index: number, value: string) {
    const newSkills = [...cvData.skills];
    newSkills[index] = { ...newSkills[index], name: value };
    setCVData({ ...cvData, skills: newSkills });
  }

  function addSkill() {
    setCVData({
      ...cvData,
      skills: [...cvData.skills, { name: '', years: 0, description: '' }],
    });
  }

  function removeSkill(index: number) {
    const newSkills = cvData.skills.filter((_, i) => i !== index);
    setCVData({ ...cvData, skills: newSkills });
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        idPrefix="skill"
        items={cvData.skills}
        onReorder={(skills) => setCVData({ ...cvData, skills })}
        renderItem={(skill, index, id) => (
          <SortableItem id={id} className="items-center p-2">
            <Input
              aria-label={`Skill ${index + 1}`}
              value={skill.name}
              onChange={(e) => updateSkill(index, e.target.value)}
              className={`flex-1 ${TOUCH_DEFAULT_CLASS}`}
            />
            <RemoveButton
              label={`Remove skill ${index + 1}`}
              onClick={() => removeSkill(index)}
            />
          </SortableItem>
        )}
      />
      <AddButton onClick={addSkill}>Add Skill</AddButton>
    </div>
  );
}
