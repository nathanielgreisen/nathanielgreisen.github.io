import { useEffect, useRef } from 'react';

export function ExamSettings({ recall, onRecall, extraChoice, onExtraChoice, extremeChallenge, onExtremeChallenge, disabled }) {
  const details = useRef(null);
  const summary = useRef(null);

  useEffect(() => {
    const dismiss = event => {
      const menu = details.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  return (
    <details className="quiz-settings" ref={details}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !details.current.open) return;
        event.preventDefault();
        details.current.open = false;
        summary.current?.focus();
      }}>
      <summary ref={summary}>Settings</summary>
      <div className="quiz-settings-menu" role="group" aria-label="Exam settings">
        {onRecall && (
          <label className="guess-option">
            <input type="checkbox" checked={recall} onChange={event => onRecall(event.target.checked)} />
            Recall mode
          </label>
        )}
        {onExtraChoice && (
          <>
            <label className="guess-option">
              <input type="checkbox" checked={extraChoice} disabled={disabled} aria-describedby="extra-choice-help"
                onChange={event => onExtraChoice(event.target.checked)} />
              Show five answer choices
            </label>
            <p id="extra-choice-help">Adds a shuffled choice to unanswered questions and new mock finals.</p>
          </>
        )}
        {onExtremeChallenge && (
          <>
            <label className="guess-option">
              <input type="checkbox" checked={extremeChallenge} disabled={disabled} aria-describedby="extreme-challenge-help"
                onChange={event => onExtremeChallenge(event.target.checked)} />
              Extreme Challenge
            </label>
            <p id="extreme-challenge-help">AI-generated variants. These are not official questions. Progress is saved separately.</p>
          </>
        )}
      </div>
    </details>
  );
}
