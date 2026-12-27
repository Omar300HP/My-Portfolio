import { useState } from "react";
import { education, jobs, person, skills } from "@/content/portfolio";
import { useMedia } from "@/hooks/useMedia";
import { PHONE } from "@/lib/quality";
import { awayProps, contactLinks } from "../room/Panel";
import css from "./closing.module.css";

/* Renders of the room above, made in advance. They are decoration, so alt stays empty. */
function Cutout({ name, className }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/assets/room/${name}.webp`} alt="" width="760" height="760" loading="lazy" decoding="async" className={className} draggable={false} />;
}

function Job({ job, phone, onChapter }) {
  const [open, setOpen] = useState(false);
  const more = Boolean(job.points.length || job.stack.length || job.flagship || job.links?.length);
  return (
    <li className={css.job} data-fold={phone && more ? (open ? "open" : "shut") : undefined}>
      <h3>{job.company}</h3>
      <div>
        <p className={css.when}>{job.period}</p>
        <p className={css.role}>
          {job.title}, {job.place}
          {job.formerly ? `, formerly ${job.formerly}` : null}
        </p>
      </div>
      <div>
        <p>{job.summary}</p>
        {more ? (
          <>
            <button type="button" className={css.toggle} aria-expanded={open} aria-controls={`job-${job.id}-more`} onClick={() => setOpen((o) => !o)}>
              {open ? "Hide details" : "Show details"}
            </button>
            <div id={`job-${job.id}-more`} className={css.fold}>
              {job.points.length ? (
                <ul>
                  {job.points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              ) : null}
              {job.stack.length ? <p className={css.stack}>{job.stack.join(", ")}</p> : null}
              {job.flagship || job.links?.length ? (
                <p className={css.jobLinks}>
                  {job.flagship ? (
                    <a
                      href="#dental"
                      onClick={(e) => {
                        e.preventDefault();
                        onChapter("dental");
                      }}
                    >
                      See this work
                    </a>
                  ) : null}
                  {job.links?.map((l) => (
                    <a key={l.href} href={l.href} {...awayProps(true)}>{l.label}</a>
                  ))}
                </p>
              ) : null}
            </div>
          </>
        ) : null}
      </div>
    </li>
  );
}

export default function Closing({ onChapter }) {
  const phone = useMedia(PHONE);
  return (
    <>
      <section id="history" className={css.history} aria-labelledby="history-title">
        <div className={css.historyHead}>
          <h2 id="history-title">Work history</h2>
          <Cutout name="map" className={css.map} />
        </div>
        <ol className={css.jobs}>
          {jobs.map((j) => <Job key={j.id} job={j} phone={phone} onChapter={onChapter} />)}
        </ol>
        <div className={css.skills}>
          <h2>Skills</h2>
          <dl>
            {skills.map((s) => (
              <div key={s.title}>
                <dt>{s.title}</dt>
                <dd>{s.items.join(", ")}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className={css.education}>
          <Cutout name="board" className={css.board} />
          <div>
            <h2>Education</h2>
            <h3>{education.degree}</h3>
            <p>
              {education.school}, {education.year}
            </p>
          </div>
          <div>
            <h2>Languages</h2>
            <ul>
              {person.languages.map((l) => <li key={l}>{l}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <footer id="contact" className={css.contact}>
        <div>
          <h2>Contact</h2>
          <p>
            {person.name}. {person.role} at {person.now}.
          </p>
          <ul>
            {contactLinks().map((l) => (
              <li key={l.label} data-lead={!l.away && l.label !== "CV" ? "" : undefined}>
                <a href={l.href} {...awayProps(l.away)}>{l.text}</a>
              </li>
            ))}
          </ul>
        </div>
        <Cutout name="postbox" className={css.postbox} />
      </footer>
    </>
  );
}
