import { useEffect, useRef, useState } from 'react';
import { loadNote, loadNoteSummaries, maxNoteBody, maxNoteTitle, saveNote } from './notes';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' });

function blankNote() {
  return { id: crypto.randomUUID(), revision: null, title: '', body: '' };
}

export function NotesSidebar({ open, onOpenChange }) {
  const [saved, setSaved] = useState(blankNote);
  const [draft, setDraft] = useState({ title: '', body: '' });
  const [notes, setNotes] = useState(null);
  const [listError, setListError] = useState(false);
  const [listRequest, setListRequest] = useState(0);
  const [pending, setPending] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [nextNote, setNextNote] = useState(null);
  const toggle = useRef(null);
  const heading = useRef(null);
  const titleInput = useRef(null);
  const cancel = useRef(null);
  const title = draft.title.trim();
  const dirty = title !== saved.title || draft.body !== saved.body;

  function hide() {
    onOpenChange(false);
    setNextNote(null);
    toggle.current?.focus();
  }

  useEffect(() => {
    if (open) heading.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadNoteSummaries().then(rows => {
      if (!active) return;
      setNotes(rows);
      setListError(false);
    }).catch(() => { if (active) setListError(true); });
    return () => { active = false; };
  }, [open, listRequest]);

  useEffect(() => {
    if (nextNote) cancel.current?.focus();
  }, [nextNote]);

  function useNote(note) {
    setSaved(note);
    setDraft({ title: note.title, body: note.body });
    setConflict(false);
  }

  function edit(property, value) {
    setDraft(previous => ({ ...previous, [property]: value }));
    setStatus('');
  }

  async function changeNote(target) {
    setNextNote(null);
    setStatus('');
    setError('');
    if (target.kind === 'new') {
      useNote(blankNote());
      titleInput.current?.focus();
      return;
    }

    setPending('open');
    try {
      const note = await loadNote(target.id);
      if (!note) {
        setError('This note is no longer available.');
        setListRequest(request => request + 1);
        return;
      }
      useNote(note);
      setStatus('Note opened.');
    } catch {
      setError('Couldn’t open that note. Try again.');
    } finally {
      setPending('');
    }
  }

  function requestNote(target) {
    if (pending) return;
    if (dirty) setNextNote(target);
    else void changeNote(target);
  }

  async function persist(asCopy = false) {
    if (pending || !title || !dirty || (conflict && !asCopy)) return;
    const target = asCopy ? blankNote() : saved;
    if (asCopy) {
      setSaved(target);
      setConflict(false);
    }
    setPending('save');
    setStatus('');
    setError('');
    const note = { title, body: draft.body };
    try {
      const row = await saveNote({ ...target, ...note });
      if (!row) {
        setConflict(true);
        return;
      }
      setSaved(row);
      setConflict(false);
      setDraft(current => current.title.trim() === note.title && current.body === note.body
        ? { title: row.title, body: row.body } : current);
      setStatus(asCopy ? 'Copy saved to your account.' : 'Saved to your account.');
      setListRequest(request => request + 1);
    } catch {
      setError('Couldn’t save the note. Try again.');
    } finally {
      setPending('');
    }
  }

  const titleCounts = new Map();
  for (const note of notes ?? []) titleCounts.set(note.title, (titleCounts.get(note.title) ?? 0) + 1);

  return (
    <div className="notes-layer">
      <div className="notes-drawer" data-open={open}
        onKeyDown={event => {
          if (open && event.key === 'Escape') {
            event.preventDefault();
            hide();
          }
        }}>
        <button type="button" ref={toggle} className="notes-toggle" aria-controls="study-notes"
          aria-expanded={open} aria-label={open ? 'Hide notes' : 'Open notes'}
          onClick={() => open ? hide() : onOpenChange(true)}>
          {open ? 'Hide' : 'Notes'}
        </button>

        <aside id="study-notes" className="notes-panel" aria-labelledby="notes-heading" inert={!open}>
          <h2 id="notes-heading" ref={heading} tabIndex={-1}>Notes</h2>
          <form className="notes-editor" onSubmit={event => { event.preventDefault(); void persist(); }}>
            <div className="notes-library">
              <label className="visually-hidden" htmlFor="saved-notes">Open saved note</label>
              <select id="saved-notes" value="" disabled={!notes?.length || Boolean(pending) || Boolean(nextNote)}
                onChange={event => requestNote({ kind: 'open', id: event.target.value })}>
                <option value="" disabled>
                  {listError && !notes?.length ? 'Saved notes unavailable' : !notes ? 'Loading saved notes…' :
                    notes.length ? 'Open saved note' : 'No saved notes yet'}
                </option>
                {notes?.map(note => (
                  <option key={note.id} value={note.id}>
                    {titleCounts.get(note.title) === 1 ? note.title : `${note.title} · ${dateFormat.format(new Date(note.updated_at))}`}
                  </option>
                ))}
              </select>
              <button type="button" className="secondary" disabled={Boolean(pending) || Boolean(nextNote)}
                onClick={() => requestNote({ kind: 'new' })}>New</button>
            </div>

            {listError && <button type="button" className="text-button notes-retry"
              onClick={() => setListRequest(request => request + 1)}>Retry saved notes</button>}

            {nextNote && <div className="notes-confirmation" role="group" aria-label="Unsaved changes">
              <p>{nextNote.kind === 'new' ? 'Start a new note and discard your changes?' : 'Open this note and discard your changes?'}</p>
              <div className="notes-actions">
                <button ref={cancel} type="button" className="secondary" onClick={() => setNextNote(null)}>Cancel</button>
                <button type="button" className="secondary" onClick={() => changeNote(nextNote)}>Discard changes</button>
              </div>
            </div>}

            <label className="visually-hidden" htmlFor="note-title">Note name</label>
            <input id="note-title" ref={titleInput} type="text" value={draft.title} placeholder="Note name" maxLength={maxNoteTitle}
              disabled={pending === 'open' || Boolean(nextNote)} onChange={event => edit('title', event.target.value)} />

            <label className="visually-hidden" htmlFor="notes-body">Note text</label>
            <textarea id="notes-body" className="notes-paper" value={draft.body} maxLength={maxNoteBody}
              disabled={pending === 'open' || Boolean(nextNote)} onChange={event => edit('body', event.target.value)} />

            <div className="notes-actions">
              <button type="submit" className="primary" disabled={!title || !dirty || Boolean(pending) || Boolean(nextNote) || conflict}>
                {pending === 'save' ? 'Saving…' : 'Save note'}
              </button>
              {conflict && <button type="button" className="secondary" disabled={!title || Boolean(pending) || Boolean(nextNote)}
                onClick={() => persist(true)}>Save a copy</button>}
              {dirty && !pending && !error && !conflict && <span className="notes-status">Unsaved</span>}
            </div>
            {pending === 'open' && <p className="notes-status" role="status">Opening note…</p>}
            {status && !dirty && <p className="notes-status" role="status">{status}</p>}
            {(error || conflict) && <p className="notes-status" role="alert">
              {error || 'This note changed elsewhere. Save a copy or reopen the saved note.'}
            </p>}
          </form>
        </aside>
      </div>
    </div>
  );
}
