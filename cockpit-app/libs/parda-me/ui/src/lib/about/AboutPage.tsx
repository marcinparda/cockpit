import { Fragment } from 'react';
import { ExternalLink } from '../shared/ExternalLink';
import { formatFullDate } from '../shared/date';
import type { EntrySummary } from '../shared/types';
import { PROJECTS, type Project } from './projects';

function AboutIntroductionSection() {
  return (
    <section>
      <div className="flex flex-col items-center">
        <img
          className="mb-5 h-64 w-64 rounded-full border-2 border-yellow-200"
          alt="Portrait of bald man on blurry forest background."
          src="/face.png"
          width={256}
          height={256}
          loading="eager"
          fetchPriority="high"
        />
        <header className="flex flex-col items-center">
          <h1 className="mb-2">Marcin Parda</h1>
          <h2 className="mt-0 text-gray-600">
            Senior Developer Developer with Python
          </h2>
        </header>
      </div>
      <p>
        Specialist with over 5 years of experience, including over 1.5 years as
        a senior developer. Acting as a code mentor and technical recruiter.
        Regular attendee and seasonal speaker at IT meetings and blogger. Active
        participant in events such as Advent of Code and hackathons.
      </p>
      <p>
        I am an optimistic minimalist who found happiness in learning new
        things. A relaxed and fun atmosphere is important to me when interacting
        with people. I enjoy confronting my thoughts with others. In my free
        time I play football, boardgames and develop AI powered apps.
      </p>
      <a href="/work">More about my work background</a>
    </section>
  );
}

function AboutProjectItem({ project }: { project: Project }) {
  return (
    <div className="pb-2">
      <div className="flex items-center gap-2 pb-1">
        {project.liveUrl ? (
          <ExternalLink href={project.liveUrl}>
            <span className="text-xl">{project.name}</span>
          </ExternalLink>
        ) : (
          <span className="text-xl">{project.name}</span>
        )}
      </div>
      <div className="pb-2">
        <ExternalLink href={project.codeUrl}>
          <div className="flex items-center gap-2">
            <img className="not-prose" src="/github.svg" alt="Github logo" />
            <span>Code</span>
          </div>
        </ExternalLink>
      </div>
      <p className="mt-1 text-gray-600">{project.description}</p>
    </div>
  );
}

function AboutProjectsSection() {
  return (
    <section>
      <div className="flex flex-col lg:gap-6">
        <div>
          <h2>What I am working on in my free time:</h2>
          {PROJECTS.map((project) => (
            <AboutProjectItem key={project.name} project={project} />
          ))}
        </div>
      </div>
    </section>
  );
}

function AboutRecentPostSection({ posts }: { posts: EntrySummary[] }) {
  return (
    <section className="pb-24">
      <h2>My recent blogposts</h2>
      <div className="border-t border-b py-0">
        {posts.map((post) => (
          <Fragment key={post.href}>
            {/* `!`: in Tailwind 4 the prose element rules beat a plain margin utility. */}
            <hr className="m-0! first:hidden" />
            <a
              href={post.href}
              className="not-prose flex justify-between gap-4 py-2 opacity-75 transition-all hover:opacity-100"
            >
              <span>{post.title}</span>
              <span>{formatFullDate(post.pubDate)}</span>
            </a>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

export interface AboutPageProps {
  /** The newest posts, newest first. */
  recentPosts: EntrySummary[];
}

export function AboutPage({ recentPosts }: AboutPageProps) {
  return (
    <main className="flex flex-col gap-8">
      <AboutIntroductionSection />
      <AboutProjectsSection />
      <AboutRecentPostSection posts={recentPosts} />
    </main>
  );
}
