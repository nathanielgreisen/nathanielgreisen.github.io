import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { EdgeGrid } from './EdgeGrid';
import { QuestionScripture } from './QuestionScripture';
import { loadProgress, progressKey, saveProgress, supabase } from './backend';
import { choiceLetters, choiceOrder, orderedQuestions, relabelExplanation, shuffleChoices } from './quiz-order';
import {
  createRound, dueQuestions, mockRound, needsPractice, openRound, retainSchedule, retryRound, roundQuestions,
  scheduleAnswer, scheduleMockMisses,
} from './study';
import { answeredCount, courses } from './courses';
import './style.css';

function Access({ sessionError }) {
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const formRef = useRef(null);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email').trim(), password: form.get('password') };
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result = creating
        ? await supabase.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
        : await supabase.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (!result.data.session && creating) {
        setCreating(false);
        setNotice('Check your email to confirm your account.');
        formRef.current.elements.password.value = '';
      }
    } catch (problem) {
      setError(problem.message || 'Unable to connect. Try again.');
    } finally {
      setPending(false);
    }
  }

  function changeMode() {
    setCreating(!creating);
    setError('');
    setNotice('');
    formRef.current.elements.password.value = '';
  }

  return (
    <main className="shell shell--access">
      <form className="access" aria-label={creating ? 'Create an account' : 'Sign in'} ref={formRef} onSubmit={submit}>
        <label className="visually-hidden" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" placeholder="Email" autoComplete="username" maxLength={254} required />
        <label className="visually-hidden" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" placeholder="Password" required
          minLength={creating ? 8 : undefined} autoComplete={creating ? 'new-password' : 'current-password'} />
        {(error || sessionError) && <p className="message" role="alert">{error || sessionError}</p>}
        {notice && <p className="message" role="status">{notice}</p>}
        <div className="access-actions">
          <button className="primary" type="submit" disabled={pending}>
            {pending ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
          </button>
          <button className="text-button" type="button" onClick={changeMode} disabled={pending}>
            {creating ? 'Back to sign in' : 'Create account'}
          </button>
        </div>
      </form>
    </main>
  );
}

function currentRoute() {
  const [path, query] = location.hash.slice(1).split('?');
  const [slug, mode] = path.split('/');
  const course = courses.find(course => slug === course.slug);
  if (mode === 'mock' && course?.mockSize) return { course, mode, recall: false };
  return { course, mode: ['retry', 'due'].includes(mode) ? mode : 'practice', recall: new URLSearchParams(query).has('recall') };
}

function quizLink(course, mode = 'practice', recall = false) {
  return `#${course.slug}${mode === 'practice' ? '' : `/${mode}`}${recall ? '?recall' : ''}`;
}

function Courses({ progress, now, signOut, signingOut, error }) {
  return (
    <main className="shell shell--courses">
      <div className="courses">
        <nav className="course-grid" aria-label="Courses">
          {courses.map(course => {
            const record = progress[progressKey(course.slug, course.version)];
            const count = answeredCount(course, record?.answers);
            const dueCount = dueQuestions(course, record, now).length;
            const reviewing = openRound(record?.study?.due);
            return (
              <div className="panel course-card" key={course.slug}>
                <a className="course-card-main" href={quizLink(course)}>
                  <span className="course-code">{course.code}</span>
                  <span className="course-title">{course.title}</span>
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
      <button className="text-button sign-out" onClick={signOut} disabled={signingOut}>Sign out</button>
    </main>
  );
}

function QuestionFigure({ figure, lazy = false }) {
  return <img className="quiz-figure" src={figure.image} alt={figure.alt} loading={lazy ? 'lazy' : undefined} />;
}

function QuestionContext({ course, question, lazy }) {
  return (
    <>
      {course.scriptureAttribution && <QuestionScripture question={question} attribution={course.scriptureAttribution} />}
      {question.figure && <QuestionFigure figure={question.figure} lazy={lazy} />}
      {question.code && <pre className="question-code" tabIndex={0}><code>{question.code}</code></pre>}
    </>
  );
}

function QuizText({ text }) {
  // Draw each combining macron over its own glyph to keep adjacent negations distinct.
  return text.split(/([a-zA-Z]\u0304)/).map((part, index) => {
    if (index % 2 === 0) return part;
    const letter = part[0];
    return (
      <span key={index} className="boolean-negation">
        <span aria-hidden="true">{letter}</span>
        <span className="visually-hidden">{` not ${letter} `}</span>
      </span>
    );
  });
}

function AnswerContent({ answer, code, lazy }) {
  if (typeof answer !== 'string') return <QuestionFigure figure={answer} lazy={lazy} />;
  if (code) return <code className="answer-code">{answer}</code>;
  return <span><QuizText text={answer} /></span>;
}

function AnswerReview({ course, questions, answers, guesses, orders }) {
  return (
    <ol className="review">
      {questions.map(item => {
        const answer = answers[item.id];
        const order = choiceOrder(item, orders?.[item.id]);
        return (
          <li key={item.id}>
            <h3><QuizText text={item.prompt} /></h3>
            <QuestionContext course={course} question={item} lazy />
            <div className="review-answer">
              <p>Your answer · {choiceLetters[order.indexOf(answer)]}{guesses[item.id] ? ' · Guessed' : ''}</p>
              <AnswerContent answer={item.choices[answer]} code={item.codeChoices} lazy />
            </div>
            {answer !== item.correct && (
              <div className="review-answer">
                <p>Correct answer · {choiceLetters[order.indexOf(item.correct)]}</p>
                <AnswerContent answer={item.choices[item.correct]} code={item.codeChoices} lazy />
              </div>
            )}
            {item.explanation && <p className="explanation"><QuizText text={relabelExplanation(item.explanation, order)} /></p>}
            <details className="review-options">
              <summary>All choices</summary>
              <ul>
                {order.map((number, position) => (
                  <li key={number}><span className="choice-letter">{choiceLetters[position]}.</span>{' '}
                    <AnswerContent answer={item.choices[number]} code={item.codeChoices} lazy />
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

function practiceRound(course, record) {
  // Older active attempts may have answers and no saved question order.
  return record && (record.question_order || record.choice_order || Object.keys(record.answers).length)
    ? { ...record, choice_order: record.choice_order ?? shuffleChoices(course.questions) }
    : createRound(course, course.questions);
}

function Quiz({ course, mode, recall, onRecall, record, now, onSave, onConflict }) {
  const practice = mode === 'practice';
  const retry = mode === 'retry';
  const due = mode === 'due';
  const mock = mode === 'mock';
  const study = record?.study ?? {};
  const dueTargets = dueQuestions(course, record, now);
  const [initialRound] = useState(() => {
    if (practice) return practiceRound(course, record);
    if (study[mode]) return study[mode];
    if (retry) return retryRound(course, record);
    if (mock) return mockRound(course, record);
    return dueTargets.length ? createRound(course, dueTargets, record) : null;
  });
  const attempt = practice
    ? {
        answers: record?.answers ?? initialRound.answers,
        question_order: record?.question_order ?? initialRound.question_order,
        choice_order: record?.choice_order ?? initialRound.choice_order,
      }
    : study[mode] ?? initialRound;
  const answers = attempt?.answers ?? {};
  const guesses = (practice ? study.guesses : attempt?.guesses) ?? {};
  const orders = attempt?.choice_order;
  const questions = practice
    ? orderedQuestions(course, attempt.question_order)
    : roundQuestions(course, attempt);
  const firstUnanswered = questions.findIndex(question => !Object.hasOwn(answers, question.id));
  const [index, setIndex] = useState(firstUnanswered);
  const savingRequest = useRef(false);
  const [choice, setChoice] = useState(null);
  const [guessed, setGuessed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const heading = useRef(null);
  const firstChoice = useRef(null);
  const nextButton = useRef(null);
  const question = questions[index];
  const order = question ? choiceOrder(question, orders?.[question.id]) : [];
  const submitted = question ? answers[question.id] : undefined;
  const complete = index < 0;
  const showingFeedback = !mock && submitted !== undefined;
  const showChoices = !recall || revealed || choice !== null || submitted !== undefined;
  const count = questions.filter(item => Object.hasOwn(answers, item.id)).length;
  const score = questions.filter(item => answers[item.id] === item.correct).length;
  const retryTargets = complete && (practice || retry) ? needsPractice(questions, answers, guesses) : [];
  const modeTitle = { retry: 'Retry missed & guessed', due: 'Review due', mock: 'Mock final' };
  const resultTitle = { practice: 'Quiz complete', retry: 'Retry complete', due: 'Review complete', mock: 'Mock final complete' };

  useEffect(() => { heading.current?.focus(); }, [index]);
  useEffect(() => { if (revealed) firstChoice.current?.focus(); }, [revealed]);
  useEffect(() => { if (showingFeedback) nextButton.current?.focus(); }, [showingFeedback]);

  async function save(attempt) {
    if (savingRequest.current || conflict) return false;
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
    const nextAnswers = { ...answers, [question.id]: choice };
    const nextGuesses = guessed ? { ...guesses, [question.id]: true } : guesses;
    const updated = { answers: nextAnswers, choice_order: orders, question_order: attempt.question_order };
    const schedule = scheduleAnswer(record, question, !guessed && choice === question.correct, Date.now(), mode);
    await save(practice
      ? { ...updated, study: { ...study, schedule, guesses: nextGuesses } }
      : { study: { ...study, schedule, [mode]: { ...updated, guesses: nextGuesses } } });
  }

  async function restart() {
    const targets = practice ? course.questions : retry ? retryTargets : dueTargets;
    const next = mock ? mockRound(course, record) : createRound(course, targets, attempt);
    const payload = practice
      ? { ...next, study: { ...study, schedule: retainSchedule(course, record), guesses: {}, retry: null } }
      : { study: { ...study, [mode]: next } };
    if (await save(payload)) {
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

  async function moveMock(next) {
    const finishing = next === questions.length;
    const changed = choice !== null && choice !== submitted;
    if (changed || finishing) {
      const currentAnswers = changed ? { ...answers, [question.id]: choice } : answers;
      if (finishing && questions.some(item => !Object.hasOwn(currentAnswers, item.id))) return;
      const schedule = finishing ? scheduleMockMisses(record, questions, currentAnswers, Date.now()) : study.schedule;
      const saved = await save({ study: { ...study, schedule, mock: { ...attempt, answers: currentAnswers } } });
      if (!saved) return;
    }
    goTo(finishing ? -1 : next);
  }

  return (
    <main className="shell shell--quiz">
      <section className="quiz" aria-label={course.title}>
        <header className="quiz-header">
          <a href={practice ? "#" : quizLink(course, "practice", recall)} className="text-button">{practice ? "All courses" : "Full quiz"}</a>
          <span className="course-code">{course.code}</span>
        </header>
        {!mock && (!complete || practice) && (
          <div className="quiz-tools" role="group" aria-label="Practice tools">
            {practice && (dueTargets.length > 0 || openRound(study.due)) && (
              <a className="text-button" href={quizLink(course, 'due', recall)}>
                {openRound(study.due) ? 'Resume review' : `Review due (${dueTargets.length})`}
              </a>
            )}
            {practice && course.mockSize && (
              <a className="text-button" href={quizLink(course, 'mock')}>
                {study.mock ? openRound(study.mock) ? 'Resume mock final' : 'Mock final results' : 'Mock final'}
              </a>
            )}
            <label className="guess-option">
              <input type="checkbox" checked={recall} onChange={event => onRecall(event.target.checked)} />
              Recall mode
            </label>
          </div>
        )}
        <div className="panel quiz-panel">
          <header className="quiz-course">
            <h1>{course.title}</h1>
            {!practice && <p className="quiz-mode">{modeTitle[mode]}</p>}
            {questions.length > 0 && <span>{count} / {questions.length} answered</span>}
          </header>
          {questions.length > 0 && <progress aria-label="Questions answered" value={count} max={questions.length} />}
          {!questions.length ? (
            <p className="score">{due ? "No questions due." : "No missed or guessed questions to retry."}</p>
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
                {practice && <button className="secondary" onClick={() => setConfirmReset(true)}
                  disabled={confirmReset || conflict}>Restart quiz</button>}
                {mock && <button className="primary" onClick={() => setConfirmReset(true)}
                  disabled={confirmReset || conflict}>New mock final</button>}
                {retry && retryTargets.length > 0 && <button className="primary" onClick={restart}
                  disabled={saving || conflict}>{saving ? 'Saving…' : `Retry remaining (${retryTargets.length})`}</button>}
                {due && dueTargets.length > 0 && <button className="primary" onClick={restart}
                  disabled={saving || conflict}>{saving ? 'Saving…' : `Review due (${dueTargets.length})`}</button>}
              </div>
              {confirmReset && (
                <div className="reset" role="group" aria-label="Restart confirmation">
                  <p>{mock ? "Replace your previous mock final?" : "Clear your full quiz answers and retry round?"}</p>
                  <div className="quiz-actions">
                    <button className="secondary" disabled={saving} onClick={() => setConfirmReset(false)}>Cancel</button>
                    <button className="primary" disabled={saving || conflict} onClick={restart}>{saving ? 'Saving…' : mock ? 'Start new mock' : 'Clear answers'}</button>
                  </div>
                </div>
              )}
              {reviewing && <AnswerReview course={course} questions={questions} answers={answers} guesses={guesses} orders={orders} />}
            </>
          ) : (
            <>
              {course.conventions && (
                <details className="quiz-conventions">
                  <summary>Conventions</summary>
                  <p>{course.conventions}</p>
                </details>
              )}
              <p className="step">Question {index + 1} of {questions.length}{!mock && question.topic && ` · ${question.topic}`}</p>
              <h2 id="prompt" ref={heading} tabIndex={-1}><QuizText text={question.prompt} /></h2>
              <QuestionContext key={question.id} course={course} question={question} />
              {showChoices && <fieldset className="choices" aria-labelledby="prompt" disabled={saving || showingFeedback || conflict}>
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
                {mock ? (
                  <>
                    {index > 0 && <button className="secondary" disabled={saving || conflict}
                      onClick={() => moveMock(index - 1)}>Previous question</button>}
                    <button className="primary" disabled={(choice === null && submitted === undefined) || saving || conflict}
                      onClick={() => moveMock(index + 1)}>
                      {saving ? 'Saving…' : index + 1 === questions.length ? 'Finish mock final' : 'Next question'}
                    </button>
                  </>
                ) : !showChoices ? (
                  <button className="primary" onClick={() => setRevealed(true)}>Show choices</button>
                ) : submitted === undefined ? (
                  <>
                    <button className="primary" disabled={choice === null || saving || conflict}
                      onClick={submitAnswer}>{saving ? 'Saving…' : 'Check answer'}</button>
                    <label className="guess-option">
                      <input type="checkbox" checked={guessed} disabled={saving || conflict}
                        onChange={event => setGuessed(event.target.checked)} />
                      I guessed
                    </label>
                  </>
                ) : (
                  <button className="primary" ref={nextButton} onClick={() => goTo(index + 1 === questions.length ? -1 : index + 1)}>{index + 1 === questions.length ? 'View results' : 'Next question'}</button>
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

function Study({ signOut }) {
  const [{ course, mode, recall }, setRoute] = useState(currentRoute);
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [request, setRequest] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const update = () => { setRoute(currentRoute()); tick(); };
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
  if (!course) return <Courses progress={progress} now={now} signOut={leave} signingOut={signingOut} error={signOutError} />;

  function toggleRecall(enabled) {
    history.replaceState(null, '', quizLink(course, mode, enabled));
    setRoute(currentRoute());
  }

  const key = progressKey(course.slug, course.version);
  return <Quiz key={`${key}:${mode}`} course={course} mode={mode} recall={recall} onRecall={toggleRecall} record={progress[key]} now={now} onConflict={reload}
    onSave={row => setProgress(previous => ({ ...previous, [key]: row }))} />;
}

function App() {
  const [session, setSession] = useState(undefined);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    const parameters = new URLSearchParams(location.hash.slice(1));
    if (parameters.has('error')) {
      setSessionError('This confirmation link is invalid or expired.');
      history.replaceState(null, '', location.pathname + location.search);
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') history.replaceState(null, '', location.pathname);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (session === undefined) return <main className="shell"><p role="status">Checking session…</p></main>;
  return session
    ? <Study key={session.user.id} signOut={() => supabase.auth.signOut({ scope: 'local' })} />
    : <Access sessionError={sessionError} />;
}

createRoot(document.getElementById('root')).render(<><EdgeGrid /><App /></>);
