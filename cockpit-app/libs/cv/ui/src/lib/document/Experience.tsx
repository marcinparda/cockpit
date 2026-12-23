import { SectionTitle } from './SectionTitle';
import { TypographySmall } from '@cockpit-app/shared-react-ui';
import type { Experience as ExperienceItem } from '@cockpit-app/cv-util';

export interface ExperienceProps {
  experience: ExperienceItem[];
}

export function Experience({ experience }: ExperienceProps) {
  return (
    <section className="mb-4">
      <SectionTitle>EXPERIENCE</SectionTitle>
      {experience.map((item, idx) => (
        <div className="mb-6" key={idx}>
          <div className="mb-2 flex items-start justify-between gap-x-4 max-sm:flex-col">
            <h4 className="text-base font-bold">{item.title}</h4>
            <div className="text-right text-sm text-gray-600 max-sm:text-left">
              {`${item.date}; ${item.location}`}
            </div>
          </div>
          <div className="mb-2 text-sm font-semibold">{item.company}</div>
          {item.details && <TypographySmall>{item.details}</TypographySmall>}
          <ul className="ml-4 flex list-disc flex-col gap-1 text-xs max-sm:text-sm">
            {item.description.map((desc, i) => (
              <li key={i}>{desc}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
