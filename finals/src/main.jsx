import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { loadProgress, progressKey, saveProgress, supabase } from './backend';
import { choiceLetters, choiceOrder, orderedQuestions, relabelExplanation, shuffleChoices, shuffleQuestions } from './quiz-order';
import { answeredCount, courses } from './courses';
import './style.css';

function AccessMark() {
  return <div className="access-mark" aria-hidden="true"><span /></div>;
}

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
      <section className="panel access" aria-labelledby="access-title">
        <AccessMark />
        <h1 id="access-title">Finals</h1>
        <h2>{creating ? 'Create account' : 'Sign in'}</h2>
        <form ref={formRef} onSubmit={submit}>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" maxLength={254} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required
            minLength={creating ? 8 : undefined} autoComplete={creating ? 'new-password' : 'current-password'}
            aria-describedby={creating ? 'password-hint' : undefined} />
          {creating && <p className="hint" id="password-hint">At least 8 characters.</p>}
          {(error || sessionError) && (
            <p className="message" role="alert">{error || sessionError}</p>
          )}
          {notice && <p className="message" role="status">{notice}</p>}
          <button className="primary" type="submit" disabled={pending}>
            {pending ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <button className="text-button switch" type="button" onClick={changeMode} disabled={pending}>
          {creating ? 'Back to sign in' : 'Create an account'}
        </button>
      </section>
    </main>
  );
}

function currentCourse() {
  return courses.find(course => location.hash === `#${course.slug}`);
}

function Courses({ progress, signOut, signingOut, error }) {
  return (
    <main className="shell">
      <section className="courses" aria-labelledby="courses-title">
        <div className="course-heading">
          <h1 id="courses-title">Select a course</h1>
          <button className="text-button" onClick={signOut} disabled={signingOut}>Sign out</button>
        </div>
        <nav className="course-grid" aria-label="Courses">
          {courses.map(course => {
            const count = answeredCount(course, progress[progressKey(course.slug, course.version)]?.answers);
            return (
              <a className="panel course-card" key={course.slug} href={`#${course.slug}`}>
                <span className="course-code">{course.code}</span>
                <span className="course-title">{course.title}</span>
                <span className="course-count">{count > 0 ? `${count} / ${course.questions.length} answered` : `${course.questions.length} questions`}</span>
              </a>
            );
          })}
        </nav>
        {error && <p className="message" role="alert">{error}</p>}
      </section>
    </main>
  );
}

function QuestionFigure({ figure }) {
  return <img className="quiz-figure" src={figure.image} alt={figure.alt} />;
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

function QuestionPassage({ passage, attribution }) {
  return (
    <figure className="quiz-passage">
      <blockquote cite={passage.source_url}>{passage.text}</blockquote>
      <figcaption>
        <a href={passage.source_url} target="_blank" rel="noreferrer">{passage.reference} ({passage.translation})</a>
        {attribution && <small>{attribution}</small>}
      </figcaption>
    </figure>
  );
}

function AnswerContent({ answer, code }) {
  if (typeof answer !== 'string') return <QuestionFigure figure={answer} />;
  if (code) return <code className="answer-code">{answer}</code>;
  return <span><QuizText text={answer} /></span>;
}

function Quiz({ course, record, onSave, onConflict }) {
  const answers = record?.answers ?? {};
  // An attempt saved before question shuffling was introduced follows the source order.
  const [sequence, setSequence] = useState(() => record ? record.question_order : shuffleQuestions(course));
  const questions = orderedQuestions(course, sequence);
  const firstUnanswered = questions.findIndex(question => !Object.hasOwn(answers, question.id));
  const [index, setIndex] = useState(firstUnanswered);
  const [choice, setChoice] = useState(null);
  const [orders, setOrders] = useState(() => record?.choice_order ?? shuffleChoices(course));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const heading = useRef(null);
  const question = questions[index];
  const order = question ? choiceOrder(question, orders?.[question.id]) : [];
  const submitted = question ? answers[question.id] : undefined;
  const complete = index < 0;
  const count = answeredCount(course, answers);
  const score = questions.filter(item => answers[item.id] === item.correct).length;

  useEffect(() => { heading.current?.focus(); }, [index]);

  async function save(attempt) {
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
      setSaving(false);
    }
  }

  async function restart() {
    const nextOrders = shuffleChoices(course, orders);
    const nextSequence = shuffleQuestions(course, sequence);
    if (await save({ answers: {}, choice_order: nextOrders, question_order: nextSequence })) {
      setOrders(nextOrders);
      setSequence(nextSequence);
      setConfirmReset(false);
      setReviewing(false);
      setChoice(null);
      setIndex(0);
    }
  }

  function advance() {
    setChoice(null);
    setIndex(index + 1 === questions.length ? -1 : index + 1);
  }

  return (
    <main className="shell shell--quiz">
      <section className="quiz" aria-label={course.title}>
        <header className="quiz-header">
          <a href="#" className="text-button">All courses</a>
          <span className="course-code">{course.code}</span>
        </header>
        <div className="panel quiz-panel">
          <header className="quiz-course">
            <h1>{course.title}</h1>
            <span>{count} / {questions.length} answered</span>
          </header>
          <progress aria-label="Questions answered" value={count} max={questions.length} />
          {complete ? (
            <>
              <h2 ref={heading} tabIndex={-1}>Quiz complete</h2>
              <p className="score">{score} / {questions.length} correct</p>
              <div className="quiz-actions">
                <button className="secondary" aria-expanded={reviewing} onClick={() => setReviewing(!reviewing)}>
                  {reviewing ? 'Hide answers' : 'Review answers'}
                </button>
                <button className="primary" onClick={() => setConfirmReset(true)} disabled={confirmReset || conflict}>Restart quiz</button>
              </div>
              {confirmReset && (
                <div className="reset" role="group" aria-label="Restart confirmation">
                  <p>Clear your answers for this course and start again?</p>
                  <div className="quiz-actions">
                    <button className="secondary" disabled={saving} onClick={() => setConfirmReset(false)}>Cancel</button>
                    <button className="primary" disabled={saving || conflict} onClick={restart}>{saving ? 'Saving…' : 'Clear answers'}</button>
                  </div>
                </div>
              )}
              {reviewing && (
                <ol className="review">
                  {questions.map(item => {
                    const userAnswer = answers[item.id];
                    const itemOrder = choiceOrder(item, orders?.[item.id]);
                    return (
                      <li key={item.id}>
                        <h3><QuizText text={item.prompt} /></h3>
                        {item.passage && <QuestionPassage passage={item.passage} attribution={course.scriptureAttribution} />}
                        <div className="review-answer">
                          <p>Your answer</p>
                          <AnswerContent answer={item.choices[userAnswer]} code={item.codeChoices} />
                        </div>
                        {userAnswer !== item.correct && (
                          <div className="review-answer">
                            <p>Correct answer</p>
                            <AnswerContent answer={item.choices[item.correct]} code={item.codeChoices} />
                          </div>
                        )}
                        {item.explanation && <p className="explanation"><QuizText text={relabelExplanation(item.explanation, itemOrder)} /></p>}
                      </li>
                    );
                  })}
                </ol>
              )}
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
              {question.passage && <QuestionPassage passage={question.passage} attribution={course.scriptureAttribution} />}
              {question.figure && <QuestionFigure figure={question.figure} />}
              {question.code && <pre className="question-code"><code>{question.code}</code></pre>}
              <fieldset className="choices" aria-labelledby="prompt" disabled={saving || submitted !== undefined || conflict}>
                {order.map((number, position) => {
                  const checked = (submitted ?? choice) === number;
                  const result = submitted === undefined ? undefined
                    : number === question.correct ? 'correct' : checked ? 'incorrect' : undefined;
                  return (
                    <label className="choice" key={number} data-result={result}>
                      <input type="radio" name="choice" value={number} checked={checked} onChange={() => setChoice(number)} />
                      <span className="choice-letter">{choiceLetters[position]}.</span>
                      <AnswerContent answer={question.choices[number]} code={question.codeChoices} />
                      {result && <span className="choice-result">{result === 'correct' ? 'Correct' : 'Incorrect'}</span>}
                    </label>
                  );
                })}
              </fieldset>
              {submitted !== undefined && (
                <div className="feedback explanation" role="status">
                  <strong>{submitted === question.correct ? 'Correct' : 'Incorrect'}. Answer {choiceLetters[order.indexOf(question.correct)]}.</strong>
                  {question.explanation && <> <QuizText text={relabelExplanation(question.explanation, order)} /></>}
                </div>
              )}
              <div className="quiz-actions">
                {submitted === undefined ? (
                  <button className="primary" disabled={choice === null || saving || conflict}
                    onClick={() => save({
                      answers: { ...answers, [question.id]: choice }, choice_order: orders, question_order: sequence,
                    })}>{saving ? 'Saving…' : 'Check answer'}</button>
                ) : (
                  <button className="primary" onClick={advance}>{index + 1 === questions.length ? 'View results' : 'Next question'}</button>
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
  const [course, setCourse] = useState(currentCourse);
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [request, setRequest] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  useEffect(() => {
    const update = () => setCourse(currentCourse());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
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
  if (!course) return <Courses progress={progress} signOut={leave} signingOut={signingOut} error={signOutError} />;

  const key = progressKey(course.slug, course.version);
  return <Quiz key={key} course={course} record={progress[key]} onConflict={reload}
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

createRoot(document.getElementById('root')).render(<App />);
