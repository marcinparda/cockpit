import type { CVData } from '@cockpit-app/cv-util';
import { AddButton, RemoveButton, TextField } from './SectionControls';

interface SummaryEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

export function SummaryEditor({ cvData, setCVData }: SummaryEditorProps) {
  function updateParagraph(index: number, value: string) {
    const newSummary = [...cvData.summary];
    newSummary[index] = value;
    setCVData({ ...cvData, summary: newSummary });
  }

  function addParagraph() {
    setCVData({ ...cvData, summary: [...cvData.summary, ''] });
  }

  function removeParagraph(index: number) {
    const newSummary = cvData.summary.filter((_, i) => i !== index);
    setCVData({ ...cvData, summary: newSummary });
  }

  return (
    <div className="flex flex-col gap-4">
      {cvData.summary.map((paragraph, index) => (
        <TextField
          key={index}
          label={`Paragraph ${index + 1}`}
          rows={3}
          value={paragraph}
          onChange={(value) => updateParagraph(index, value)}
          labelAction={
            <RemoveButton
              label={`Remove paragraph ${index + 1}`}
              onClick={() => removeParagraph(index)}
            />
          }
        />
      ))}
      <AddButton onClick={addParagraph}>Add Paragraph</AddButton>
    </div>
  );
}
