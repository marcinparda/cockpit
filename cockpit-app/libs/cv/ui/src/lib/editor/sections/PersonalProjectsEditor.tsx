import type { CVData, PersonalProject } from '@cockpit-app/cv-util';
import {
  AddButton,
  PointsField,
  RemoveButton,
  TextField,
} from './SectionControls';
import { SortableItem, SortableList } from './SortableList';

interface PersonalProjectsEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

type ProjectTextField = Exclude<keyof PersonalProject, 'description'>;

export function PersonalProjectsEditor({
  cvData,
  setCVData,
}: PersonalProjectsEditorProps) {
  function updateProject(
    index: number,
    field: keyof PersonalProject,
    value: string | string[],
  ) {
    const newProjects = [...cvData.personalProjects];
    newProjects[index] = {
      ...newProjects[index],
      [field]: value,
    };
    setCVData({ ...cvData, personalProjects: newProjects });
  }

  function addProject() {
    setCVData({
      ...cvData,
      personalProjects: [
        ...cvData.personalProjects,
        {
          name: '',
          liveUrl: '',
          code: '',
          date: '',
          description: [''],
        },
      ],
    });
  }

  function removeProject(index: number) {
    const newProjects = cvData.personalProjects.filter((_, i) => i !== index);
    setCVData({ ...cvData, personalProjects: newProjects });
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        idPrefix="project"
        items={cvData.personalProjects}
        onReorder={(personalProjects) =>
          setCVData({ ...cvData, personalProjects })
        }
        renderItem={(project, index, id) => {
          const field = (name: ProjectTextField, label: string) => (
            <TextField
              label={label}
              value={project[name]}
              onChange={(value) => updateProject(index, name, value)}
            />
          );
          return (
            <SortableItem id={id} className="items-start p-4">
              <div className="flex flex-1 flex-col gap-3">
                {field('name', 'Name')}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {field('liveUrl', 'Live URL')}
                  {field('code', 'Code URL')}
                </div>
                {field('date', 'Date')}
                <PointsField
                  points={project.description}
                  onChange={(points) =>
                    updateProject(index, 'description', points)
                  }
                />
              </div>
              <RemoveButton
                label={`Remove project ${index + 1}`}
                onClick={() => removeProject(index)}
              />
            </SortableItem>
          );
        }}
      />
      <AddButton onClick={addProject}>Add Project</AddButton>
    </div>
  );
}
