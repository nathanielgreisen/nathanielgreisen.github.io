import { useState } from 'react';
import { scriptureReferences, scriptureUrls } from './scripture';

export function QuestionScripture({ question, attribution }) {
  const { prompt, passage } = question;
  const references = scriptureReferences(prompt, passage?.reference);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  if (!references.length) return null;

  const reference = references[selected];
  const urls = scriptureUrls(reference);
  return (
    <div className="question-scripture">
      {passage && (
        <figure className="quiz-passage">
          <blockquote cite={passage.source_url}>{passage.text}</blockquote>
          <figcaption>
            {passage.reference} ({passage.translation})
            {attribution && <small>{attribution}</small>}
          </figcaption>
        </figure>
      )}
      <details className="scripture-reader" onToggle={event => setOpen(event.currentTarget.open)}>
        <summary>{references.length === 1 ? `Read ${reference} (ESV)` : 'Read passages (ESV)'}</summary>
        {open && (
          <div className="scripture-reader-body">
            {references.length > 1 && (
              <div className="scripture-passage-list" role="group" aria-label="Scripture passages">
                {references.map((item, index) => (
                  <button key={item} className="secondary" type="button" aria-pressed={selected === index}
                    onClick={() => setSelected(index)}>{item}</button>
                ))}
              </div>
            )}
            <iframe className="scripture-frame" src={urls.embed} aria-label={`${reference} (ESV)`}
              referrerPolicy="no-referrer" sandbox="allow-scripts" />
            <a className="scripture-source" href={urls.source} target="_blank" rel="noreferrer">Open on ESV.org</a>
          </div>
        )}
      </details>
    </div>
  );
}
