import type { CVData, Achievement } from '@cockpit-app/cv-util';
import { AddButton, RemoveButton, TextField } from './SectionControls';
import { SortableItem, SortableList } from './SortableList';

interface AchievementsEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

export function AchievementsEditor({
  cvData,
  setCVData,
}: AchievementsEditorProps) {
  function updateAchievement(
    index: number,
    field: keyof Achievement,
    value: string,
  ) {
    const newAchievements = [...cvData.achievements];
    newAchievements[index] = {
      ...newAchievements[index],
      [field]: value,
    };
    setCVData({ ...cvData, achievements: newAchievements });
  }

  function addAchievement() {
    setCVData({
      ...cvData,
      achievements: [...cvData.achievements, { title: '', description: '' }],
    });
  }

  function removeAchievement(index: number) {
    const newAchievements = cvData.achievements.filter((_, i) => i !== index);
    setCVData({ ...cvData, achievements: newAchievements });
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        idPrefix="achievement"
        items={cvData.achievements}
        onReorder={(achievements) => setCVData({ ...cvData, achievements })}
        renderItem={(achievement, index, id) => (
          <SortableItem id={id} className="items-start p-4">
            <div className="flex flex-1 flex-col gap-3">
              <TextField
                label="Title"
                value={achievement.title}
                onChange={(value) => updateAchievement(index, 'title', value)}
              />
              <TextField
                label="Description"
                rows={3}
                value={achievement.description}
                onChange={(value) =>
                  updateAchievement(index, 'description', value)
                }
              />
            </div>
            <RemoveButton
              label={`Remove achievement ${index + 1}`}
              onClick={() => removeAchievement(index)}
            />
          </SortableItem>
        )}
      />
      <AddButton onClick={addAchievement}>Add Achievement</AddButton>
    </div>
  );
}
