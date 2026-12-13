import { ExternalLink } from '../shared/ExternalLink';
import { RECOMMENDATIONS } from './recommendations';

function WorkDescriptionSection() {
  return (
    <section>
      <h1>What I do as a developer?</h1>
      <div className="flex flex-col">
        <p>
          In my daily work, I focus on creating applications and websites for my
          clients. Throughout this process,{' '}
          <b>I place great emphasis on code quality, testing</b>, and ensuring
          that the code, both mine and my colleagues', meets business
          requirements. I refactor old code and create new code that is easy to
          maintain and extend.{' '}
          <b>
            I also make sure that website performance is at the highest possible
            level
          </b>
          .
        </p>
        <p>
          I participate in project{' '}
          <b>planning, document requirements and blockers, estimate tasks</b>,
          whether during scrum meetings or discussions with the client about the
          development of their project. I have also been involved in the process
          of <b>creating architecture for greenfield projects</b> and{' '}
          <b>participated in project workshops.</b>
        </p>
        <p>
          <b>I was leading team developing internal applications.</b> Handled
          requirements gathering with managers, authored user stories, assigned
          tasks, set priorities for architecture and complex feature
          development, and facilitated a smooth project handover to management.
        </p>
        <p>
          I invest in learning, either for myself or others.{' '}
          <b>
            I present knowledge in company lightning talks, create newsletters
          </b>{' '}
          related to JavaScript, or simply assist other (less and more
          experienced) developers in their struggles with frontend topics. In my
          free time, I <b>write articles</b> and participate as a student in
          valuable online courses.
        </p>
        <p>
          If there is no time for refactoring in a project, I actively advocate
          for finding time for it if I believe it is beneficial for all parties
          involved (client-final consumer-developer).
        </p>
        <p>
          Additionally, I enjoy participating in programming and sports events
          such as hackathons and football tournaments organized by the companies
          I work for.
        </p>
        <div>
          <a className="text-xl" href="/cv.pdf">
            My CV
          </a>
        </div>
      </div>
    </section>
  );
}

function WorkStackSection() {
  return (
    <section>
      <h2>My technology stack</h2>
      <p>
        My <b>main frontend stack:</b>
      </p>
      <ul>
        <li>
          <b>Typescript</b>/Javascript/Node.js
        </li>
        <li>
          <b>React.js 19</b> - RSC, Tanstack Query/Redux/Zustand, React testing
          library, React hook forms
        </li>
        <li>Vite - Vitest</li>
        <li>Nx - monorepos</li>
        <li>Tailwindcss</li>
        <li>React Testing Library</li>
      </ul>
      <p>
        My <b>main backend stack:</b>
      </p>
      <ul>
        <li>FastAPI</li>
        <li>Python</li>
        <li>PostgreSQL</li>
        <li>SQLAlchemy</li>
        <li>REST</li>
      </ul>
      <p>
        <b>I am working/worked also with:</b>
      </p>
      <p>
        AI models, Next.js 14, Vue, Astro, Angular, Express.js, NestJS, Docker,
        Prisma, various CSS frameworks, GraphQL, Prisma, Jest, Playwright, MobX,
        TypeORM, Angular, Figma, Scrum, Jira, Github, Gitlab
      </p>
    </section>
  );
}

const CERTIFICATES: { name: string; href?: string }[] = [
  {
    name: 'Microsoft Certified: Azure AI Fundamentals',
    href: 'https://learn.microsoft.com/en-us/users/marcinparda-4951/transcript/dr5qkspz1zz5wwe',
  },
  {
    name: 'Microsoft Certified: Azure Fundamentals',
    href: 'https://learn.microsoft.com/en-us/users/marcinparda-4951/transcript/dr5qkspz1zz5wwe',
  },
  {
    name: 'AI Devs 3 - AI integration and building agents',
    href: 'https://credsverse.com/credentials/db5b4dbe-dfc9-4d5c-8ac2-5603bc8111de',
  },
  {
    name: 'AI Devs 2 - Connect GPT-4 with application and automation logic',
    href: 'https://credsverse.com/credentials/b211c75b-ae57-428c-8b5c-53ef0cda0028',
  },
  {
    name: 'FastAPI masterclass from scratch',
    href: 'https://www.udemy.com/certificate/UC-193cea79-54ad-48e6-bb21-40718b7f9cae/',
  },
  { name: 'Architecture on Frontend (Architektura na Froncie)' },
  {
    name: 'Modern Frontend - Next.js, React, GraphQL and TypeScript',
    href: 'https://certificates.typeofweb.com/4317e23913.pdf',
  },
];

function WorkCertificatesSection() {
  return (
    <section>
      <h2>Certificates</h2>
      <ul>
        {CERTIFICATES.map(({ name, href }) => (
          <li key={name}>
            {href ? <ExternalLink href={href}>{name}</ExternalLink> : name}
          </li>
        ))}
      </ul>
    </section>
  );
}

function WorkRecommendationsSection() {
  return (
    <section className="pb-12">
      <h2>Recommendations</h2>
      <div className="flex flex-col gap-12">
        {RECOMMENDATIONS.map(({ recommender, recommendationText }) => (
          <div key={recommender.name}>
            <div className="flex items-center gap-3 pb-4">
              <img
                className="not-prose h-16 w-16 rounded-full border-2 border-yellow-200 dark:border-yellow-700"
                src={recommender.imageSource}
                alt={`Portrait of a ${recommender.name}`}
              />
              <div className="flex flex-col">
                <ExternalLink href={recommender.linkedinProfileUrl}>
                  <span className="text-xl font-bold">{recommender.name}</span>
                </ExternalLink>
                <span className="text-gray-600 dark:text-gray-400">
                  {recommender.title}
                </span>
              </div>
            </div>
            <p className="text-justify">{recommendationText}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function WorkPage() {
  return (
    <div className="flex flex-col gap-8">
      <WorkDescriptionSection />
      <WorkStackSection />
      <WorkCertificatesSection />
      <WorkRecommendationsSection />
    </div>
  );
}
