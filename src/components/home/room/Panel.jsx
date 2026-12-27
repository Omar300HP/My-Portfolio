import Link from "next/link";
import { disciplines, jobs, person, projects } from "@/content/portfolio";
import css from "../home.module.css";

export const discipline = (id) => disciplines.find((d) => d.id === id);
export const job = (id) => jobs.find((j) => j.id === id);

/** main: the ones that also fit in the short station panel. */
export function contactLinks() {
  return [
    person.email && { label: "Email", text: person.email, href: `mailto:${person.email}`, main: true },
    person.phone && { label: "Phone", text: person.phone, href: person.phoneHref },
    person.github && { label: "GitHub", text: "GitHub", href: person.github, main: true, away: true },
    person.linkedin && { label: "LinkedIn", text: "LinkedIn", href: person.linkedin, main: true, away: true },
    person.cv && { label: "CV", text: "CV", href: person.cv },
  ].filter(Boolean);
}

export const awayProps = (away) => (away ? { target: "_blank", rel: "noreferrer" } : null);

function Tools({ list }) {
  return (
    <p className={css.tools}>
      <strong>Tools</strong> {list.join(", ")}
    </p>
  );
}

function JobList({ list, onJob, summary }) {
  return (
    <ol className={css.jobs}>
      {list.map((j) => (
        <li key={j.id} onPointerEnter={() => onJob(j.id)} onPointerLeave={() => onJob(null)}>
          <h3>{j.company}</h3>
          <p className={css.kind}>{summary ? j.period : `${j.place}. ${j.period}`}</p>
          {summary ? <p>{j.summary}</p> : null}
        </li>
      ))}
    </ol>
  );
}

export const CONTENT = {
  lab: {
    title: "Dental lab",
    cta: "See the dental work",
    body: ({ onJob }) => <JobList list={jobs.filter((j) => j.flagship)} onJob={onJob} summary />,
  },
  ai: {
    title: discipline("ai").name,
    cta: "See the projects",
    body: () => (
      <>
        <p className={css.lead}>{discipline("ai").line}</p>
        <article>
          <h3>{projects.find((p) => p.id === "receipt-digitizer").name}</h3>
          <p>{projects.find((p) => p.id === "receipt-digitizer").line}</p>
        </article>
        <Tools list={discipline("ai").tools} />
      </>
    ),
  },
  "3d": {
    title: discipline("3d").name,
    cta: "See the 3D work",
    body: () => (
      <>
        <p className={css.lead}>{discipline("3d").line}</p>
        <article>
          <h3>{job("atomica").company}</h3>
          <p>{job("atomica").points[0]}</p>
        </article>
        <Tools list={discipline("3d").tools} />
      </>
    ),
  },
  "full-stack": {
    title: discipline("fullstack").name,
    cta: "Take the machine apart",
    body: () => (
      <>
        <p className={css.lead}>{discipline("fullstack").line}</p>
        <Tools list={discipline("fullstack").tools} />
      </>
    ),
  },
  projects: {
    title: "Projects",
    cta: "See all projects",
    body: () => (
      <ul className={css.jobs}>
        {projects.map((p, i) => (
          <li key={p.id}>
            <h3>{p.name}</h3>
            <p className={css.kind}>{p.kind}</p>
            {i === 0 ? <p>{p.line}</p> : null}
            {i === 0 && p.href ? <Link href={p.href} className={css.play}>{p.cta}</Link> : null}
          </li>
        ))}
      </ul>
    ),
  },
  history: {
    title: "Work history",
    cta: "Read the full history",
    body: ({ onJob }) => <JobList list={jobs} onJob={onJob} />,
  },
  contact: {
    title: "Contact",
    cta: "Go to contact",
    body: () => (
      <>
        <p className={css.lead}>
          {person.role}, {person.now}
        </p>
        <ul className={css.links}>
          {contactLinks().filter((l) => l.main).map((l) => (
            <li key={l.label}>
              <a href={l.href} {...awayProps(l.away)}>{l.text}</a>
            </li>
          ))}
        </ul>
      </>
    ),
  },
};

export default function Panel({ station, headingRef, onClose, onJob, onChapter }) {
  const { title, cta, body } = CONTENT[station.id];
  return (
    <section key={station.id} className={css.panel} aria-labelledby="station-title">
      <div className={css.panelHead}>
        <h2 id="station-title" ref={headingRef} tabIndex={-1}>{title}</h2>
        <button type="button" className={css.back} onClick={onClose}>
          Back<span className={css.quiet}> to the room</span>
        </button>
      </div>
      <div className={css.panelBody}>
        {body({ onJob })}
        <a
          className={css.cta}
          href={`#${station.chapter}`}
          onClick={(e) => {
            e.preventDefault();
            onChapter(station.chapter);
          }}
        >
          {cta}
        </a>
      </div>
    </section>
  );
}
