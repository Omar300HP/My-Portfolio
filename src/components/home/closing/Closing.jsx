import { education, jobs, person, skills } from "@/content/portfolio";
import { awayProps, contactLinks } from "../room/Panel";
import css from "./closing.module.css";

/* Renders of the room above, made in the browser. They are decoration, so alt stays empty.
   Until they arrive an empty box holds their place; without WebGL there is nothing to wait for. */
function Cutout({ stickers, name, className }) {
  if (stickers === false) return null;
  const src = stickers?.[name];
  if (!src) return <div className={className} aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={className} draggable={false} />;
}

function Job({ job, onChapter }) {
  return (
    <li className={css.job}>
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
    </li>
  );
}

export default function Closing({ stickers, onChapter }) {
  return (
    <>
      <section id="history" className={css.history} aria-labelledby="history-title">
        <div className={css.historyHead}>
          <h2 id="history-title">Work history</h2>
          <Cutout stickers={stickers} name="map" className={css.map} />
        </div>
        <ol className={css.jobs}>
          {jobs.map((j) => <Job key={j.id} job={j} onChapter={onChapter} />)}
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
          <Cutout stickers={stickers} name="board" className={css.board} />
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
        <Cutout stickers={stickers} name="postbox" className={css.postbox} />
      </footer>
    </>
  );
}
