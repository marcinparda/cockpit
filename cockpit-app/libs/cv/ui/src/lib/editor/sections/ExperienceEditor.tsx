import type { CVData, Experience } from '@cockpit-app/cv-util';
import {
  AddButton,
  PointsField,
  RemoveButton,
  TextField,
} from './SectionControls';
import { SortableItem, SortableList } from './SortableList';

interface ExperienceEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

type ExperienceTextField = Exclude<keyof Experience, 'description'>;

export function ExperienceEditor({ cvData, setCVData }: ExperienceEditorProps) {
  function updateExperience(
    index: number,
    field: keyof Experience,
    value: string | string[],
  ) {
    const newExperience = [...cvData.experience];
    newExperience[index] = {
      ...newExperience[index],
      [field]: value,
    };
    setCVData({ ...cvData, experience: newExperience });
  }

  function addExperience() {
    setCVData({
      ...cvData,
      experience: [
        ...cvData.experience,
        {
          title: '',
          company: '',
          date: '',
          location: '',
          description: [''],
        },
      ],
    });
  }

  function removeExperience(index: number) {
    const newExperience = cvData.experience.filter((_, i) => i !== index);
    setCVData({ ...cvData, experience: newExperience });
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        idPrefix="experience"
        items={cvData.experience}
        onReorder={(experience) => setCVData({ ...cvData, experience })}
        renderItem={(exp, index, id) => {
          const field = (name: ExperienceTextField, label: string) => (
            <TextField
              label={label}
              value={exp[name] ?? ''}
              onChange={(value) => updateExperience(index, name, value)}
            />
          );
          return (
            <SortableItem id={id} className="items-start p-4">
              <div className="flex flex-1 flex-col gap-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {field('title', 'Title')}
                  {field('company', 'Company')}
                </div>
                {field('details', 'Details (optional)')}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {field('date', 'Date')}
                  {field('location', 'Location')}
                </div>
                <PointsField
                  points={exp.description}
                  onChange={(points) =>
                    updateExperience(index, 'description', points)
                  }
                />
              </div>
              <RemoveButton
                label={`Remove experience ${index + 1}`}
                onClick={() => removeExperience(index)}
              />
            </SortableItem>
          );
        }}
      />
      <AddButton onClick={addExperience}>Add Experience</AddButton>
    </div>
  );
}
