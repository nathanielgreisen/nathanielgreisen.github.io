import { useCallback, useEffect, useId, useRef, useState } from 'react';

export default function SettingsPopup({ showGrid, onShowGridChange, showPenPreview, onShowPenPreviewChange }: {
  showGrid: boolean;
  onShowGridChange: (visible: boolean) => void;
  showPenPreview: boolean;
  onShowPenPreviewChange: (visible: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const gridToggle = useRef<HTMLInputElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return;
    gridToggle.current?.focus();
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener('keydown', closeOnEscape, true);
    return () => document.removeEventListener('keydown', closeOnEscape, true);
  }, [close, open]);

  return <div className="canvas-settings">
    <button type="button" ref={trigger} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => open ? close() : setOpen(true)}>
      Settings
    </button>
    {open && <div className="settings-popup" id={id} role="dialog" aria-labelledby={`${id}-title`}
      onKeyDown={event => event.stopPropagation()}>
      <div className="settings-popup-header">
        <h2 id={`${id}-title`}>Settings</h2>
        <button type="button" onClick={close}>Close</button>
      </div>
      <label className="settings-option">
        <input type="checkbox" ref={gridToggle} checked={showGrid}
          onChange={event => onShowGridChange(event.currentTarget.checked)} />
        Show grid lines
      </label>
      <label className="settings-option">
        <input type="checkbox" checked={showPenPreview}
          onChange={event => onShowPenPreviewChange(event.currentTarget.checked)} />
        Show pen preview
      </label>
    </div>}
  </div>;
}
