import { useEffect, useRef } from 'react';

export function ResetPrompt({ message, action, saving, disabled, onCancel, onConfirm, label = 'Reset confirmation' }) {
  const cancel = useRef(null);
  useEffect(() => { cancel.current?.focus(); }, []);

  return (
    <div className="panel quiz-panel quiz-reset" role="group" aria-label={label}>
      <p>{message}</p>
      <div className="quiz-actions">
        <button className="secondary" ref={cancel} disabled={saving} onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={saving || disabled} onClick={onConfirm}>{saving ? 'Saving…' : action}</button>
      </div>
    </div>
  );
}
