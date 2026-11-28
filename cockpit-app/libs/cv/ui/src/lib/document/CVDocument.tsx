import type { CVData } from '@cockpit-app/cv-util';
import { Header } from './Header';
import { Summary } from './Summary';
import { Skills } from './Skills';
import { KeyAchievements } from './KeyAchievements';
import { Experience } from './Experience';
import { Education } from './Education';
import { PersonalProjects } from './PersonalProjects';
import { Courses } from './Courses';
import { Footer } from './Footer';

export interface CVDocumentProps {
  cvData: CVData;
}

/** The CV itself, every section in print order. */
export function CVDocument({ cvData }: CVDocumentProps) {
  return (
    <>
      <Header headerData={cvData.header} />
      <Summary summary={cvData.summary} />
      <Skills skills={cvData.skills} />
      <KeyAchievements achievements={cvData.achievements} />
      <Experience experience={cvData.experience} />
      <Education education={cvData.education} />
      <PersonalProjects projects={cvData.personalProjects} />
      <Courses courses={cvData.courses} />
      <Footer />
    </>
  );
}
