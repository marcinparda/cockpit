import type { CVData, Education } from '@cockpit-app/cv-util';
import {
  AddButton,
  ITEM_CARD_CLASS,
  RemoveButton,
  TextField,
} from './SectionControls';

interface EducationEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

const FIELDS: { field: keyof Education; label: string }[] = [
  { field: 'degree', label: 'Degree' },
  { field: 'university', label: 'University' },
  { field: 'years', label: 'Years' },
];

export function EducationEditor({ cvData, setCVData }: EducationEditorProps) {
  function updateEducation(
    index: number,
    field: keyof Education,
    value: string,
  ) {
    const newEducation = [...cvData.education];
    newEducation[index] = {
      ...newEducation[index],
      [field]: value,
    };
    setCVData({ ...cvData, education: newEducation });
  }

  function addEducation() {
    setCVData({
      ...cvData,
      education: [
        ...cvData.education,
        { degree: '', university: '', years: '' },
      ],
    });
  }

  function removeEducation(index: number) {
    const newEducation = cvData.education.filter((_, i) => i !== index);
    setCVData({ ...cvData, education: newEducation });
  }

  return (
    <div className="flex flex-col gap-4">
      {cvData.education.map((edu, index) => (
        <div
          key={index}
          className={`${ITEM_CARD_CLASS} flex flex-col gap-3 p-4`}
        >
          <div className="flex items-start justify-between">
            <h3 className="text-sm font-medium">Education {index + 1}</h3>
            <RemoveButton
              label={`Remove education ${index + 1}`}
              onClick={() => removeEducation(index)}
            />
          </div>
          {FIELDS.map(({ field, label }) => (
            <TextField
              key={field}
              label={label}
              value={edu[field]}
              onChange={(value) => updateEducation(index, field, value)}
            />
          ))}
        </div>
      ))}
      <AddButton onClick={addEducation}>Add Education</AddButton>
    </div>
  );
}
