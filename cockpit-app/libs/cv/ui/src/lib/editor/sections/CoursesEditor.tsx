import { Input } from '@cockpit-app/shared-react-ui';
import type { CVData } from '@cockpit-app/cv-util';
import { TOUCH_DEFAULT_CLASS } from '../../touch';
import { AddButton, RemoveButton } from './SectionControls';
import { SortableItem, SortableList } from './SortableList';

interface CoursesEditorProps {
  cvData: CVData;
  setCVData: (data: CVData) => void;
}

export function CoursesEditor({ cvData, setCVData }: CoursesEditorProps) {
  function updateCourse(index: number, value: string) {
    const newCourses = [...cvData.courses];
    newCourses[index] = value;
    setCVData({ ...cvData, courses: newCourses });
  }

  function addCourse() {
    setCVData({ ...cvData, courses: [...cvData.courses, ''] });
  }

  function removeCourse(index: number) {
    const newCourses = cvData.courses.filter((_, i) => i !== index);
    setCVData({ ...cvData, courses: newCourses });
  }

  return (
    <div className="flex flex-col gap-4">
      <SortableList
        idPrefix="course"
        items={cvData.courses}
        onReorder={(courses) => setCVData({ ...cvData, courses })}
        renderItem={(course, index, id) => (
          <SortableItem id={id} className="items-center p-2">
            <Input
              aria-label={`Course ${index + 1}`}
              value={course}
              onChange={(e) => updateCourse(index, e.target.value)}
              className={`flex-1 ${TOUCH_DEFAULT_CLASS}`}
            />
            <RemoveButton
              label={`Remove course ${index + 1}`}
              onClick={() => removeCourse(index)}
            />
          </SortableItem>
        )}
      />
      <AddButton onClick={addCourse}>Add Course</AddButton>
    </div>
  );
}
