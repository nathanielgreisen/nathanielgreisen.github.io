import { useEffect, useRef, useState } from 'react';
import { loadProgress, progressKey, saveProgress } from './backend';
import { AnswerContent, AnswerReview, QuestionContext, QuizText } from './Question';
import { choiceLetters, choiceOrder } from './quiz-order';
import { ResetPrompt } from './ResetPrompt';
import { ExamSettings } from './ExamSettings';
import { usePageOpening, useStudyTime } from './study-activity';
import { completedMock, extraChoiceEnabled, mockRound, roundQuestions, scheduleMockMisses } from './study';

const leaveMessage = 'Leave this mock final and discard all answers from this attempt?';
const emptyGuesses = {};

export function MockFinal({ course, record, leaveGuard, practiceHref, onSave, statistics, challengeSettings }) {
  const [draft, setDraft] = useState(null);
  const [reviewing, setReviewing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [justFinished, setJustFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const result = completedMock(course, record);
  usePageOpening(statistics, course, 'mock');
  useStudyTime(statistics, course, 'mock', '', !draft);

  async function persist(updateStudy) {
    if (busy.current) return false;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      let previous = record;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const row = await saveProgress(course, previous, { study: updateStudy(previous) });
        if (row) {
          onSave(row);
          return true;
        }
        const allProgress = await loadProgress();
        previous = allProgress[progressKey(course.slug, course.version)];
      }
      setError('Progress changed in another tab. Try again.');
      return false;
    } catch {
      setError('Couldn’t save the mock final. Try again.');
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function start() {
    setError('');
    setReviewing(false);
    setConfirmReset(false);
    setJustFinished(false);
    setDraft(mockRound(course, record));
    statistics.record(course, 'mock', { started: 1 });
  }

  async function finish(answers) {
    const questions = roundQuestions(course, draft.question_order);
    if (questions.length !== course.mockSize || questions.some(item => !Object.hasOwn(answers, item.id))) return;
    const saved = await persist(previous => ({
      ...previous?.study,
      schedule: scheduleMockMisses(previous, questions, answers, Date.now()),
      mock: { ...draft, answers },
    }));
    if (saved) {
      let score = 0;
      for (const question of questions) {
        const correct = Number(answers[question.id] === question.correct);
        score += correct;
        statistics.record(course, 'mock', { answered: 1, correct }, question.id);
      }
      statistics.record(course, 'mock', { completed: 1, best: score });
      leaveGuard.current = null;
      setJustFinished(true);
      setDraft(null);
    }
  }

  async function reset() {
    if (draft) {
      statistics.record(course, 'mock', { resets: 1 });
      leaveGuard.current = null;
      setConfirmReset(false);
      setError('');
      setDraft(null);
      return;
    }
    if (await persist(previous => ({ ...previous?.study, mock: null }))) {
      statistics.record(course, 'mock', { resets: 1 });
      setReviewing(false);
      setConfirmReset(false);
      setDraft(null);
    }
  }

  function back(event) {
    if (!draft && !busy.current) return;
    event.preventDefault();
    if (!busy.current) {
      setConfirmReset(false);
      setConfirmExit(true);
    }
  }

  function close() {
    leaveGuard.current = null;
    setConfirmExit(false);
    setDraft(null);
    location.hash = practiceHref;
  }

  const pastQuestions = result ? roundQuestions(course, result.question_order) : [];
  const score = pastQuestions.filter(question => result.answers[question.id] === question.correct).length;
  return (
    <main className="shell shell--quiz">
      <section className="quiz" aria-label={course.title}>
        <header className="quiz-header">
          <a href={practiceHref} className="text-button" onClick={back}>Full quiz</a>
          {draft && <button className="text-button" disabled={saving || challengeSettings.changing || confirmReset}
            onClick={() => { setConfirmExit(false); setConfirmReset(true); }}>Reset mock final</button>}
          <span className="course-code">{course.code}</span>
        </header>
        {!draft && course.supportsExtraChoice && (
          <div className="quiz-tools">
            <ExamSettings extraChoice={extraChoiceEnabled(course, record)} disabled={saving || challengeSettings.changing}
              extremeChallenge={Boolean(course.isExtremeChallenge)} onExtremeChallenge={challengeSettings.change}
              onExtraChoice={enabled => persist(previous => ({ ...previous?.study, extraChoice: enabled }))} />
          </div>
        )}
        {challengeSettings.error && <p className="message" role="alert">{challengeSettings.error}</p>}
        {confirmReset && (
          <ResetPrompt message={draft ? 'Discard all answers from this mock attempt?' : 'Clear your saved mock result?'}
            action="Reset mock final" saving={saving}
            onCancel={() => setConfirmReset(false)} onConfirm={reset} />
        )}
        {confirmExit && (
          <ResetPrompt label="Leave confirmation" message={leaveMessage} action="Leave mock final"
            saving={saving} onCancel={() => setConfirmExit(false)} onConfirm={close} />
        )}
        <div className="panel quiz-panel">
          {course.isExtremeChallenge && <p className="challenge-notice">Extreme Challenge · AI-generated questions</p>}
          {draft ? (
            <MockAttempt course={course} draft={draft} saving={saving} leaveGuard={leaveGuard} onFinish={finish} statistics={statistics}
              onRestore={() => {
                if (busy.current) return;
                setConfirmExit(false);
                setConfirmReset(false);
                setDraft(null);
              }} />
          ) : (
            <>
              <header className="quiz-course"><h1>{course.title}</h1></header>
              <div className="mock-overview">
                <h2>{result ? justFinished ? 'Mock final complete' : 'Latest mock result' : 'Mock final'}</h2>
                <p className="score">{result ? `${score} / ${course.mockSize} correct` : `${course.mockSize} questions`}</p>
                <p className="mock-note">Finish in one sitting to get your score. Leaving or reloading discards your current attempt.</p>
                <div className="quiz-actions">
                  <button className="primary" disabled={saving || challengeSettings.changing || confirmReset} onClick={start}>
                    {result ? 'Start new mock final' : 'Start mock final'}
                  </button>
                  {result && <>
                    <button className="secondary" aria-expanded={reviewing} onClick={() => setReviewing(!reviewing)}>
                      {reviewing ? 'Hide answers' : 'Review answers'}
                    </button>
                    <button className="text-button" disabled={saving || challengeSettings.changing || confirmReset} onClick={() => setConfirmReset(true)}>
                      Reset mock final
                    </button>
                  </>}
                  {!result && record?.study?.mock && (
                    <button className="text-button" disabled={saving || challengeSettings.changing || confirmReset} onClick={() => setConfirmReset(true)}>
                      Reset mock final
                    </button>
                  )}
                </div>
              </div>
              {result && reviewing && (
                <AnswerReview course={course} mode="mock" questions={pastQuestions} answers={result.answers}
                  guesses={emptyGuesses} orders={result.choice_order} statistics={statistics} />
              )}
            </>
          )}
          {error && <p className="message" role="alert">{error}</p>}
        </div>
      </section>
    </main>
  );
}

function MockAttempt({ course, draft, saving, leaveGuard, onFinish, onRestore, statistics }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const question = roundQuestions(course, draft.question_order)[index];
  const choices = choiceOrder(question, draft.choice_order[question.id]);
  const count = Object.keys(answers).length;
  const heading = useRef(null);
  const restore = useRef(onRestore);
  restore.current = onRestore;

  useStudyTime(statistics, course, 'mock', question.id);
  useEffect(() => { heading.current?.focus(); }, [index]);
  useEffect(() => {
    const confirmLeave = () => window.confirm(leaveMessage);
    const warn = event => {
      event.preventDefault();
      event.returnValue = '';
    };
    const returnFromCache = event => { if (event.persisted) restore.current(); };
    leaveGuard.current = confirmLeave;
    window.addEventListener('beforeunload', warn);
    window.addEventListener('pageshow', returnFromCache);
    return () => {
      if (leaveGuard.current === confirmLeave) leaveGuard.current = null;
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pageshow', returnFromCache);
    };
  }, [leaveGuard]);

  const last = index === course.mockSize - 1;
  return (
    <>
      <header className="quiz-course">
        <h1>{course.title}</h1>
        <p className="quiz-mode">Mock final</p>
        <span>{count} / {course.mockSize} answered</span>
      </header>
      <progress aria-label="Questions answered" value={count} max={course.mockSize} />
      {course.conventions && (
        <details className="quiz-conventions"><summary>Conventions</summary><p>{course.conventions}</p></details>
      )}
      <p className="step">Question {index + 1} of {course.mockSize}</p>
      <h2 id="prompt" ref={heading} tabIndex={-1}><QuizText text={question.prompt} /></h2>
      <QuestionContext course={course} question={question} key={question.id} />
      <fieldset className="choices" aria-labelledby="prompt" disabled={saving}>
        {choices.map((number, position) => (
          <label className="choice" key={number}>
            <input type="radio" name="choice" value={number} checked={answers[question.id] === number}
              onChange={() => setAnswers(current => ({ ...current, [question.id]: number }))} />
            <span className="choice-letter">{choiceLetters[position]}.</span>
            <AnswerContent answer={question.choices[number]} code={question.codeChoices} />
          </label>
        ))}
      </fieldset>
      <div className="quiz-actions">
        {index > 0 && <button className="secondary" disabled={saving} onClick={() => setIndex(index - 1)}>Previous question</button>}
        <button className="primary" disabled={answers[question.id] === undefined || saving}
          onClick={() => last ? onFinish(answers) : setIndex(index + 1)}>
          {saving ? 'Saving…' : last ? 'Finish mock final' : 'Next question'}
        </button>
      </div>
    </>
  );
}
