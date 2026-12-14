import { NotesSidebar } from './NotesSidebar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnswerContent, AnswerReview, QuestionContext, QuizText } from './Question';
import { MockFinal } from './MockFinal';
import { ExamSettings } from './ExamSettings';
import { ResetPrompt } from './ResetPrompt';
import { loadProgress, progressKey, saveProgress } from './backend';
import { choiceLetters, choiceOrder, orderedQuestions, relabelExplanation, shuffleChoices } from './quiz-order';
import {
  completedMock, createRound, dueQuestions, extraChoiceEnabled, needsPractice, openRound, retainSchedule, retryRound, roundQuestions,
  scheduleAnswer,
} from './study';
import { answeredCount, courses } from './courses';
import { createStatistics } from './statistics';
import { usePageOpening, useStudyTime } from './study-activity';
import { StatisticsPage } from './StatisticsPage';
import { TotalStatisticsPage } from './TotalStatisticsPage';

function currentRoute() {
  const [path, query] = location.hash.slice(1).split('?');
  const [slug, mode] = path.split('/');
  if (slug === 'statistics') return { mode: 'statistics' };
  if (slug === 'total-statistics') return { mode: 'total-statistics' };
  const course = courses.find(course => slug === course.slug);
  if (mode === 'mock' && course?.mockSize) return { course, mode, recall: false };
  return { course, mode: ['retry', 'due'].includes(mode) ? mode : 'practice', recall: new URLSearchParams(query).has('recall') };
}

function quizLink(course, mode = 'practice', recall = false) {
  return `#${course.slug}${mode === 'practice' ? '' : `/${mode}`}${recall ? '?recall' : ''}`;
}

function activeBank(course, progress) {
  const official = progress[progressKey(course.slug, course.version)];
  return official?.study?.extremeChallenge === true && course.extremeCourse ? course.extremeCourse : course;
}

function Courses({ progress, now, signOut, signingOut, error, statistics }) {
  usePageOpening(statistics, undefined, 'courses');

  return (
    <main className="shell shell--courses">
      <div className="courses">
        <nav className="course-grid" aria-label="Courses">
          {courses.map(official => {
            const course = activeBank(official, progress);
            const record = progress[progressKey(course.slug, course.version)];
            const count = answeredCount(course, record?.answers);
            const dueCount = dueQuestions(course, record, now).length;
            const reviewing = openRound(record?.study?.due);
            return (
              <div className="panel course-card" key={course.slug}>
                <a className="course-card-main" href={quizLink(course)}>
                  <span className="course-code">{course.code}</span>
                  <span className="course-title">{course.title}</span>
                  {course.isExtremeChallenge && <span className="course-count challenge-card-label">Extreme Challenge</span>}
                  <span className="course-count">{count > 0 ? `${count} / ${course.questions.length} answered` : `${course.questions.length} questions`}</span>
                </a>
                {(reviewing || dueCount > 0) && (
                  <a className="course-review" href={quizLink(course, 'due')} aria-label={`Review ${course.title}${dueCount ? `, ${dueCount} due` : ''}`}>
                    {reviewing ? 'Resume review' : `${dueCount} to review`}
                  </a>
                )}
              </div>
            );
          })}
        </nav>
        {error && <p className="message" role="alert">{error}</p>}
      </div>
      <a href="#statistics" className="text-button statistics-link">Statistics</a>
      <button className="text-button sign-out" onClick={signOut} disabled={signingOut}>Sign out</button>
    </main>
  );
}

function practiceRound(course, record) {
  // Older active attempts may have answers and no saved question order.
  if (!record || !(record.question_order || record.choice_order || Object.keys(record.answers).length)) {
    return createRound(course, course.questions, record);
  }

  const savedChoices = record.choice_order;
  const unshuffledQuestions = savedChoices
    ? course.questions.filter(question => !Object.hasOwn(savedChoices, question.id) && !Object.hasOwn(record.answers, question.id))
    : course.questions;
  return {
    ...record,
    choice_order: { ...savedChoices, ...shuffleChoices(unshuffledQuestions, undefined, extraChoiceEnabled(course, record)) },
  };
}

function Quiz({ course, mode, recall, onRecall, record, now, onSave, onConflict, statistics, challengeSettings }) {
  const practice = mode === 'practice';
  const retry = mode === 'retry';
  const due = mode === 'due';
  const study = record?.study ?? {};
  const extraChoice = extraChoiceEnabled(course, record);
  const dueTargets = dueQuestions(course, record, now);
  const [initialRound] = useState(() => {
    if (practice) return practiceRound(course, record);
    if (study[mode]) return study[mode];
    if (retry) return retryRound(course, record);
    return dueTargets.length ? createRound(course, dueTargets, record) : null;
  });
  const attempt = practice
    ? {
        answers: record?.answers ?? initialRound.answers,
        question_order: record?.question_order ?? initialRound.question_order,
        choice_order: { ...initialRound.choice_order, ...record?.choice_order },
      }
    : study[mode] ?? initialRound;
  const answers = attempt?.answers ?? {};
  const guesses = (practice ? study.guesses : attempt?.guesses) ?? {};
  const orders = attempt?.choice_order;
  const sequence = attempt?.question_order;
  const questions = useMemo(() => practice
    ? orderedQuestions(course, sequence) : roundQuestions(course, sequence), [course, practice, sequence]);
  const firstUnanswered = questions.findIndex(question => !Object.hasOwn(answers, question.id));
  const [index, setIndex] = useState(firstUnanswered);
  const savingRequest = useRef(false);
  const [choice, setChoice] = useState(null);
  const [guessed, setGuessed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = saving || challengeSettings.changing;
  const [conflict, setConflict] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const heading = useRef(null);
  const firstChoice = useRef(null);
  const nextButton = useRef(null);
  const question = questions[index];
  const submitted = question ? answers[question.id] : undefined;
  const order = question ? choiceOrder(question, orders?.[question.id], submitted === undefined ? extraChoice : undefined) : [];
  const complete = index < 0;
  const nextUnanswered = questions.findIndex((item, position) => position > index && !Object.hasOwn(answers, item.id));
  const showingFeedback = submitted !== undefined;
  const showChoices = !recall || revealed || choice !== null || submitted !== undefined;
  const count = questions.filter(item => Object.hasOwn(answers, item.id)).length;
  const score = complete ? questions.filter(item => answers[item.id] === item.correct).length : 0;
  const retryTargets = complete && (practice || retry) ? needsPractice(questions, answers, guesses) : [];
  const modeTitle = { retry: 'Retry missed & guessed', due: 'Review due' };
  const resultTitle = { practice: 'Quiz complete', retry: 'Retry complete', due: 'Review complete' };

  usePageOpening(statistics, course, mode);
  useStudyTime(statistics, course, mode, question?.id);
  useEffect(() => { heading.current?.focus(); }, [index]);
  useEffect(() => { if (revealed) firstChoice.current?.focus(); }, [revealed]);
  useEffect(() => { if (showingFeedback) nextButton.current?.focus(); }, [showingFeedback]);

  async function save(attempt) {
    if (savingRequest.current || challengeSettings.changing || conflict) return false;
    savingRequest.current = true;
    setSaving(true);
    setError('');
    try {
      const row = await saveProgress(course, record, attempt);
      if (!row) {
        setConflict(true);
        setError('Progress changed in another tab or device. Reload to continue.');
        return false;
      }
      onSave(row);
      return true;
    } catch {
      setError('Couldn’t save your progress. Try again.');
      return false;
    } finally {
      savingRequest.current = false;
      setSaving(false);
    }
  }

  async function submitAnswer() {
    if (!order.includes(choice)) return;
    const nextAnswers = { ...answers, [question.id]: choice };
    const nextGuesses = guessed ? { ...guesses, [question.id]: true } : guesses;
    const updated = {
      answers: nextAnswers,
      choice_order: { ...orders, [question.id]: order },
      question_order: practice ? questions.map(item => item.id) : sequence,
    };
    const schedule = scheduleAnswer(record, question, !guessed && choice === question.correct, Date.now(), mode);
    const saved = await save(practice
      ? { ...updated, study: { ...study, schedule, guesses: nextGuesses } }
      : { study: { ...study, schedule, [mode]: { ...updated, guesses: nextGuesses } } });
    if (!saved) return;
    statistics.record(course, mode, {
      answered: 1, correct: Number(choice === question.correct), guessed: Number(guessed), reviewed: Number(!practice),
    }, question.id);
    if (count === 0) statistics.record(course, mode, { started: 1 });
    if (count + 1 === questions.length) statistics.record(course, mode, { completed: 1 });
  }

  async function changeExtraChoice(enabled) {
    if (await save({ study: { ...study, extraChoice: enabled } }) && !enabled) {
      const optionalChoice = question?.choices.length - 1;
      setChoice(current => current === optionalChoice ? null : current);
    }
  }

  async function restart() {
    const targets = practice ? course.questions : retry ? retryTargets : dueTargets;
    const next = createRound(course, targets, attempt, extraChoice);
    const payload = practice
      ? { ...next, study: { ...study, schedule: retainSchedule(course, record), guesses: {}, retry: null } }
      : { study: { ...study, [mode]: next } };
    if (await save(payload)) {
      if (practice) statistics.record(course, mode, { resets: 1 });
      setConfirmReset(false);
      setReviewing(false);
      setChoice(null);
      setGuessed(false);
      setRevealed(false);
      setIndex(0);
    }
  }

  function goTo(next) {
    setChoice(null);
    setGuessed(false);
    setRevealed(false);
    setIndex(next);
  }

  return (
    <main className="shell shell--quiz">
      <section className="quiz" aria-label={course.title}>
        <header className="quiz-header">
          <a href={practice ? "#" : quizLink(course, "practice", recall)} className="text-button">{practice ? "All courses" : "Full quiz"}</a>
          <span className="course-code">{course.code}</span>
        </header>
        <div className="quiz-tools" role="group" aria-label="Practice tools">
          {practice && (dueTargets.length > 0 || openRound(study.due)) && (
            <a className="text-button" href={quizLink(course, 'due', recall)}>
              {openRound(study.due) ? 'Resume review' : `Review due (${dueTargets.length})`}
            </a>
          )}
          {practice && course.mockSize && (
            <a className="text-button" href={quizLink(course, 'mock')}>
              {completedMock(course, record) ? 'Mock final results' : 'Mock final'}
            </a>
          )}
          {practice && count > 0 && <button className="text-button" disabled={busy || conflict}
            onClick={() => setConfirmReset(true)}>Reset practice</button>}
          <ExamSettings recall={recall} onRecall={onRecall} extraChoice={extraChoice} disabled={busy || conflict}
            onExtraChoice={course.supportsExtraChoice ? changeExtraChoice : undefined}
            extremeChallenge={Boolean(course.isExtremeChallenge)} onExtremeChallenge={challengeSettings.change} />
        </div>
        {challengeSettings.error && <p className="message" role="alert">{challengeSettings.error}</p>}
        {confirmReset && (
          <ResetPrompt
            message="Clear your practice answers and retry round? Your scheduled reviews and mock result will stay saved."
            action="Reset practice"
            saving={saving}
            disabled={conflict}
            onCancel={() => setConfirmReset(false)}
            onConfirm={restart}
          />
        )}
        <div className="panel quiz-panel">
          <header className="quiz-course">
            <h1>{course.title}</h1>
            {!practice && <p className="quiz-mode">{modeTitle[mode]}</p>}
            {questions.length > 0 && <span>{count} / {questions.length} answered</span>}
          </header>
          {course.isExtremeChallenge && <p className="challenge-notice">Extreme Challenge · AI-generated questions</p>}
          {questions.length > 0 && <progress aria-label="Questions answered" value={count} max={questions.length} />}
          {!questions.length ? (
            due && dueTargets.length ? (
              <div className="quiz-actions">
                <button className="primary" onClick={restart} disabled={busy || conflict}>
                  {saving ? 'Saving…' : `Review due (${dueTargets.length})`}
                </button>
              </div>
            ) : <p className="score">{due ? "No questions due." : "No missed or guessed questions to retry."}</p>
          ) : complete ? (
            <>
              <h2 ref={heading} tabIndex={-1}>{resultTitle[mode]}</h2>
              <p className="score">{score} / {questions.length} correct</p>
              <div className="quiz-actions">
                <button className="secondary" aria-expanded={reviewing} onClick={() => setReviewing(!reviewing)}>
                  {reviewing ? 'Hide answers' : 'Review answers'}
                </button>
                {practice && (retryTargets.length > 0 || study.retry) && (
                  <a className="primary action-link" href={quizLink(course, 'retry', recall)}>
                    {study.retry
                      ? openRound(study.retry) ? 'Resume retry' : 'Retry results'
                      : `Retry missed & guessed (${retryTargets.length})`}
                  </a>
                )}
                {retry && retryTargets.length > 0 && <button className="primary" onClick={restart}
                  disabled={busy || conflict}>{saving ? 'Saving…' : `Retry remaining (${retryTargets.length})`}</button>}
                {due && dueTargets.length > 0 && <button className="primary" onClick={restart}
                  disabled={busy || conflict}>{saving ? 'Saving…' : `Review due (${dueTargets.length})`}</button>}
              </div>
              {reviewing && <AnswerReview course={course} mode={mode} questions={questions}
                answers={answers} guesses={guesses} orders={orders} statistics={statistics} />}
            </>
          ) : (
            <>
              {course.conventions && (
                <details className="quiz-conventions">
                  <summary>Conventions</summary>
                  <p>{course.conventions}</p>
                </details>
              )}
              <p className="step">Question {index + 1} of {questions.length}{question.topic && ` · ${question.topic}`}</p>
              <h2 id="prompt" ref={heading} tabIndex={-1}><QuizText text={question.prompt} /></h2>
              <QuestionContext key={question.id} course={course} question={question} />
              {showChoices && <fieldset className="choices" aria-labelledby="prompt" disabled={busy || showingFeedback || conflict}>
                {order.map((number, position) => {
                  const checked = (choice ?? submitted) === number;
                  const result = !showingFeedback ? undefined
                    : number === question.correct ? 'correct' : checked ? 'incorrect' : undefined;
                  return (
                    <label className="choice" key={number} data-result={result}>
                      <input ref={position === 0 ? firstChoice : undefined} type="radio" name="choice" value={number}
                        checked={checked} onChange={() => setChoice(number)} />
                      <span className="choice-letter">{choiceLetters[position]}.</span>
                      <AnswerContent answer={question.choices[number]} code={question.codeChoices} />
                      {result && <span className="choice-result">{result === 'correct' ? 'Correct' : 'Incorrect'}</span>}
                    </label>
                  );
                })}
              </fieldset>}
              {showingFeedback && (
                <div className="feedback explanation" role="status">
                  <strong>{submitted === question.correct ? 'Correct' : 'Incorrect'}. Answer {choiceLetters[order.indexOf(question.correct)]}.</strong>
                  {question.explanation && <> <QuizText text={relabelExplanation(question.explanation, order)} /></>}
                </div>
              )}
              <div className="quiz-actions">
                {!showChoices ? (
                  <button className="primary" onClick={() => {
                    statistics.record(course, mode, { recalls: 1 }, question.id);
                    setRevealed(true);
                  }}>Show choices</button>
                ) : submitted === undefined ? (
                  <>
                    <button className="primary" disabled={!order.includes(choice) || busy || conflict}
                      onClick={submitAnswer}>{saving ? 'Saving…' : 'Check answer'}</button>
                    <label className="guess-option">
                      <input type="checkbox" checked={guessed} disabled={busy || conflict}
                        onChange={event => setGuessed(event.target.checked)} />
                      I guessed
                    </label>
                  </>
                ) : (
                  <button className="primary" ref={nextButton} onClick={() => goTo(nextUnanswered)}>
                    {nextUnanswered < 0 ? 'View results' : 'Next question'}
                  </button>
                )}
              </div>
            </>
          )}
          {error && <p className="message" role="alert">{error}</p>}
          {conflict && <button className="secondary reload" onClick={onConflict}>Reload progress</button>}
        </div>
      </section>
    </main>
  );
}

export default function Study({ session, signOut }) {
  const [notesOpen, setNotesOpen] = useState(false);
  return (
    <div className="study-workspace" data-notes-open={notesOpen}>
      <div className="study-content"><StudyPages session={session} signOut={signOut} /></div>
      <NotesSidebar open={notesOpen} onOpenChange={setNotesOpen} />
    </div>
  );
}

function StudyPages({ session, signOut }) {
  const [statistics] = useState(() => createStatistics(session.user.id));
  useEffect(() => { statistics.setAccessToken(session.access_token); }, [statistics, session.access_token]);
  useEffect(() => statistics.activate(), [statistics]);
  const [{ course: official, mode, recall }, setRoute] = useState(currentRoute);
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [request, setRequest] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const acceptedHash = useRef(location.hash);
  const leaveGuard = useRef(null);
  const [changingChallenge, setChangingChallenge] = useState(false);
  const [challengeError, setChallengeError] = useState('');
  const challengeRequest = useRef(false);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const update = () => {
      if (location.hash !== acceptedHash.current && leaveGuard.current && !leaveGuard.current()) {
        history.replaceState(history.state, '', acceptedHash.current);
        return;
      }
      acceptedHash.current = location.hash;
      setRoute(currentRoute());
      setChallengeError('');
      tick();
    };
    window.addEventListener('hashchange', update);
    window.addEventListener('focus', tick);
    const timer = window.setInterval(tick, 30_000);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('focus', tick);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadProgress().then(data => {
      if (active) setProgress(data);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [request]);

  function reload() {
    setLoading(true);
    setLoadError(false);
    setRequest(previous => previous + 1);
  }

  async function leave() {
    setSigningOut(true);
    setSignOutError('');
    void statistics.sync();
    const { error } = await signOut();
    if (error) {
      setSignOutError('Couldn’t sign out. Try again.');
      setSigningOut(false);
    }
  }

  if (loading || loadError) {
    return (
      <main className="shell">
        <section className="panel loading">
          {loading ? <p role="status">Loading progress…</p> : <>
            <p role="alert">Couldn’t load your progress.</p>
            <button className="secondary" onClick={reload}>Retry</button>
            <button className="text-button" disabled={signingOut} onClick={leave}>Sign out</button>
            {signOutError && <p role="alert">{signOutError}</p>}
          </>}
        </section>
      </main>
    );
  }
  if (mode === 'statistics') return <StatisticsPage statistics={statistics} progress={progress} now={now} />;
  if (mode === 'total-statistics') return <TotalStatisticsPage statistics={statistics} />;
  if (!official) return <Courses progress={progress} now={now} signOut={leave} signingOut={signingOut}
    error={signOutError} statistics={statistics} />;

  const course = activeBank(official, progress);
  const officialKey = progressKey(official.slug, official.version);

  async function changeChallenge(enabled) {
    if (challengeRequest.current) return;
    challengeRequest.current = true;
    setChangingChallenge(true);
    setChallengeError('');
    try {
      let previous = progress[officialKey];
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const row = await saveProgress(official, previous, { study: { ...previous?.study, extremeChallenge: enabled } });
        if (row) {
          setProgress(current => ({ ...current, [officialKey]: row }));
          const currentRouteState = currentRoute();
          if ((mode === 'retry' || mode === 'due') &&
            currentRouteState.course === official && currentRouteState.mode === mode) {
            const target = quizLink(official, 'practice', recall);
            history.replaceState(null, '', target);
            acceptedHash.current = location.hash;
            setRoute(currentRoute());
          }
          return;
        }
        const latest = await loadProgress();
        previous = latest[officialKey];
      }
      setChallengeError('Progress changed in another tab. Try switching modes again.');
    } catch {
      setChallengeError('Couldn’t switch modes. Try again.');
    } finally {
      challengeRequest.current = false;
      setChangingChallenge(false);
    }
  }
  const challengeSettings = {
    change: official.extremeCourse ? changeChallenge : undefined,
    changing: changingChallenge,
    error: challengeError,
  };

  function toggleRecall(enabled) {
    history.replaceState(null, '', quizLink(course, mode, enabled));
    acceptedHash.current = location.hash;
    setRoute(currentRoute());
  }

  const key = progressKey(course.slug, course.version);
  function acceptSaved(row) {
    setProgress(previous => ({ ...previous, [key]: row }));
  }

  if (mode === 'mock') {
    return <MockFinal key={key} course={course} record={progress[key]} leaveGuard={leaveGuard}
      practiceHref={quizLink(course)} onSave={acceptSaved} statistics={statistics} challengeSettings={challengeSettings} />;
  }
  return <Quiz key={`${key}:${mode}`} course={course} mode={mode} recall={recall} onRecall={toggleRecall} record={progress[key]} now={now} onConflict={reload}
    onSave={acceptSaved} statistics={statistics} challengeSettings={challengeSettings} />;
}
