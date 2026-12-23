import React from 'react';
import type { PersonalProject } from '@cockpit-app/cv-util';
import { SectionTitle } from './SectionTitle';

export interface PersonalProjectsProps {
  projects: PersonalProject[];
}

function renderCodeLinks(code: string) {
  const parts = code.split(' & ');

  return parts.map((part, index) => {
    const isUrl = part.startsWith('http://') || part.startsWith('https://');

    return (
      <React.Fragment key={index}>
        {index > 0 && ' & '}
        {isUrl ? (
          <a
            href={part}
            className="text-sm wrap-break-word text-blue-600 underline"
          >
            {part.replace('https://github.com/marcinparda/', '')}
          </a>
        ) : (
          <span className="text-sm text-blue-600">{part}</span>
        )}
      </React.Fragment>
    );
  });
}

export function PersonalProjects({ projects }: PersonalProjectsProps) {
  return (
    <section className="mb-8">
      <SectionTitle>PERSONAL PROJECTS</SectionTitle>
      {projects.map((project, idx) => (
        <div className="mb-4" key={idx}>
          <div className="mb-2 flex items-start justify-between gap-x-4 max-sm:flex-col">
            <h4 className="text-base font-bold">{project.name}</h4>
            <div className="text-right text-sm text-gray-600 max-sm:text-left">
              {project.date}
            </div>
          </div>
          <div className="mb-2">
            <span className="text-sm">Live - </span>
            <a
              href={project.liveUrl}
              className="text-sm wrap-break-word text-blue-600 underline"
            >
              {project.liveUrl}
            </a>
          </div>
          <div className="mb-2">
            <span className="text-sm">Code - </span>
            {renderCodeLinks(project.code)}
          </div>
          <ul className="ml-4 flex list-disc flex-col gap-1 text-xs max-sm:text-sm">
            {project.description.map((desc, i) => (
              <li key={i}>{desc}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
