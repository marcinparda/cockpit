import type { CVData } from '@cockpit-app/cv-util';
import { TextField } from './SectionControls';

interface HeaderEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

type HeaderTextField = Exclude<keyof CVData['header'], 'linkedin'>;

const FIELDS: { field: HeaderTextField; label: string; type?: 'email' }[] = [
  { field: 'name', label: 'Name' },
  { field: 'title', label: 'Title' },
  { field: 'phone', label: 'Phone' },
  { field: 'email', label: 'Email', type: 'email' },
];

export function HeaderEditor({ cvData, setCVData }: HeaderEditorProps) {
  function updateField(field: HeaderTextField, value: string) {
    setCVData({
      ...cvData,
      header: {
        ...cvData.header,
        [field]: value,
      },
    });
  }

  function updateLinkedin(field: 'url' | 'text', value: string) {
    setCVData({
      ...cvData,
      header: {
        ...cvData.header,
        linkedin: {
          ...cvData.header.linkedin,
          [field]: value,
        },
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {FIELDS.map(({ field, label, type }) => (
        <TextField
          key={field}
          label={label}
          type={type}
          value={cvData.header[field]}
          onChange={(value) => updateField(field, value)}
        />
      ))}
      <TextField
        label="LinkedIn URL"
        value={cvData.header.linkedin?.url || ''}
        onChange={(value) => updateLinkedin('url', value)}
      />
      <TextField
        label="LinkedIn Display Text"
        value={cvData.header.linkedin?.text || ''}
        onChange={(value) => updateLinkedin('text', value)}
      />
      <TextField
        label="Location"
        value={cvData.header.location}
        onChange={(value) => updateField('location', value)}
      />
    </div>
  );
}
