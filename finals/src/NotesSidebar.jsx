import { useEffect, useRef, useState } from 'react';

export function NotesSidebar({ open, onOpenChange }) {
  const [body, setBody] = useState('');
  const toggle = useRef(null);
  const heading = useRef(null);

  function hide() {
    onOpenChange(false);
    toggle.current?.focus();
  }

  useEffect(() => {
    if (open) heading.current?.focus({ preventScroll: true });
  }, [open]);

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
          <label className="visually-hidden" htmlFor="notes-body">Note text</label>
          <textarea id="notes-body" className="notes-paper" value={body}
            onChange={event => setBody(event.target.value)} />
        </aside>
      </div>
    </div>
  );
}
