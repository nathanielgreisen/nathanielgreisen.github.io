import { useEffect, useMemo, useState } from 'react';
import { progressKey } from './backend';
import { answeredCount, courses } from './courses';
import { QuizText } from './Question';
import { completedMock, dueQuestions } from './study';
import { usePageOpening } from './study-activity';

const formats = [
  ['practice', 'Practice'], ['retry', 'Focused retry'], ['due', 'Scheduled review'], ['mock', 'Mock final'],
];
const counters = [
  'opens', 'seen', 'elapsed_ms', 'answered', 'correct', 'guessed', 'reviewed', 'started', 'completed', 'recalls', 'resets',
];
const number = new Intl.NumberFormat();

function summarize(rows) {
  const totals = Object.fromEntries(counters.map(key => [key, 0]));
  totals.questionMs = 0;
  totals.best = 0;
  const unique = new Set();
  for (const row of rows) {
    for (const key of counters) totals[key] += Number(row[key] ?? 0);
    totals.best = Math.max(totals.best, Number(row.best ?? 0));
    if (row.question_id) {
      totals.questionMs += Number(row.elapsed_ms ?? 0);
      if (row.answered) unique.add(`${row.course}:${row.bank_version}:${row.question_id}`);
    }
  }
  return { ...totals, unique: unique.size };
}

export function duration(ms) {
  if (ms > 0 && ms < 1000) return '<1s';
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours) return `${hours}h ${minutes}m`;
  return minutes ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

function accuracy(correct, answered) {
  return answered ? `${Math.round(100 * correct / answered)}%` : '—';
}

function Metric({ label, value }) {
  return <div><dt>{label}</dt><dd>{typeof value === 'number' ? number.format(value) : value}</dd></div>;
}

function CourseProgress({ selected, progress, rows, now }) {
  return (
    <div className="stats-progress">
      {selected.map(course => {
        const record = progress[progressKey(course.slug, course.version)];
        const count = answeredCount(course, record?.answers);
        const due = dueQuestions(course, record, now).length;
        const mock = completedMock(course, record);
        const score = mock && course.questions.filter(question => mock.answers[question.id] === question.correct).length;
        const trackedMock = summarize(rows.filter(row => row.course === course.slug && row.mode === 'mock'));
        return (
          <div key={course.slug}>
            <h3><a href={`#${course.slug}`}>{course.title}</a></h3>
            <dl>
              <Metric label="Practice progress" value={`${count} / ${course.questions.length}`} />
              <Metric label="Review due" value={due} />
              <Metric label="Latest mock" value={mock ? `${score} / ${course.mockSize}` : '—'} />
              <Metric label="Best tracked mock" value={trackedMock.completed ? `${trackedMock.best} / ${course.mockSize}` : '—'} />
            </dl>
          </div>
        );
      })}
    </div>
  );
}

function QuestionBreakdown({ course, rows }) {
  const [sort, setSort] = useState('time');
  const entries = useMemo(() => {
    const byQuestion = new Map();
    for (const row of rows) {
      if (row.bank_version !== course.version || !row.question_id) continue;
      const group = byQuestion.get(row.question_id) ?? [];
      group.push(row);
      byQuestion.set(row.question_id, group);
    }
    const items = course.questions.filter(question => byQuestion.has(question.id))
      .map(question => ({ question, ...summarize(byQuestion.get(question.id)) }));
    if (sort === 'time') items.sort((a, b) => b.elapsed_ms - a.elapsed_ms);
    if (sort === 'missed') items.sort((a, b) => (b.answered - b.correct) - (a.answered - a.correct) || b.guessed - a.guessed);
    return items;
  }, [course, rows, sort]);

  return (
    <section className="stats-section stats-questions" aria-labelledby="question-stats">
      <header className="stats-section-header">
        <h2 id="question-stats">Per question</h2>
        {entries.length > 0 && <label className="stats-sort">Sort
          <select value={sort} onChange={event => setSort(event.target.value)}>
            <option value="time">Most time</option>
            <option value="missed">Most missed</option>
            <option value="order">Bank order</option>
          </select>
        </label>}
      </header>
      {entries.length ? (
        <div className="stats-table-wrap" tabIndex={0} role="region" aria-label="Per-question data">
          <table className="stats-table stats-question-table">
            <thead><tr><th scope="col">Question</th><th scope="col">Time</th><th scope="col">Views</th>
              <th scope="col">Correct</th><th scope="col">Guessed</th><th scope="col">Reviews</th></tr></thead>
            <tbody>
              {entries.map(({ question, elapsed_ms, seen, answered, correct, guessed, reviewed }) => (
                <tr key={question.id}>
                  <th scope="row"><QuizText text={question.prompt} /></th>
                  <td>{duration(elapsed_ms)}</td><td>{number.format(seen)}</td>
                  <td>{answered ? `${correct} / ${answered}` : '—'}</td>
                  <td>{number.format(guessed)}</td><td>{number.format(reviewed)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="stats-note">Question activity appears here as you study.</p>}
    </section>
  );
}

export function StatisticsPage({ statistics, progress, now }) {
  const [filter, setFilter] = useState('all');
  const [bank, setBank] = useState('');
  const [snapshot, setSnapshot] = useState({ loading: true, rows: [], error: false });
  const [request, setRequest] = useState(0);
  usePageOpening(statistics, undefined, 'statistics');

  useEffect(() => {
    let active = true;
    statistics.load().then(rows => {
      if (active) setSnapshot({ loading: false, rows, error: false });
    }).catch(() => {
      if (active) setSnapshot({ loading: false, rows: [], error: true });
    });
    return () => { active = false; };
  }, [statistics, request]);

  const official = courses.find(item => item.slug === filter);
  const course = bank === 'extreme' ? official?.extremeCourse : official;
  const selected = course ? [course] : courses;
  const rows = useMemo(() => course ? snapshot.rows.filter(row => row.course === course.slug &&
    (!bank || row.bank_version === course.version)) : snapshot.rows, [bank, course, snapshot.rows]);
  const total = useMemo(() => summarize(rows), [rows]);
  const modes = useMemo(() => formats.map(([mode, label]) => [mode, label, summarize(rows.filter(row => row.mode === mode))]),
    [rows]);
  const mock = modes.find(([mode]) => mode === 'mock')[2];
  const noActivity = !total.answered && !total.seen && !total.elapsed_ms && !total.started;
  return (
    <main className="shell shell--quiz shell--statistics">
      <section className="statistics" aria-label="Statistics">
        <header className="quiz-header">
          <a href="#" className="text-button">All courses</a>
          <a href="#total-statistics" className="text-button">Total statistics</a>
        </header>
        <div className="panel stats-panel">
          <header className="stats-section-header">
            <h1>Statistics</h1>
            <label className="stats-sort">Course
              <select value={filter} onChange={event => { setFilter(event.target.value); setBank(''); }}>
                <option value="all">All courses</option>
                {courses.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
              </select>
            </label>
            {official?.extremeCourse && (
              <label className="stats-sort">Question bank
                <select value={bank} onChange={event => setBank(event.target.value)}>
                  <option value="">Both banks</option>
                  <option value="official">Official</option>
                  <option value="extreme">Extreme Challenge</option>
                </select>
              </label>
            )}
          </header>

          {snapshot.loading && <p className="stats-note" role="status">Loading statistics…</p>}
          {snapshot.error && <div className="quiz-actions">
            <p className="stats-note" role="alert">Couldn’t load statistics.</p>
            <button className="secondary" onClick={() => {
              setSnapshot({ loading: true, rows: [], error: false });
              setRequest(value => value + 1);
            }}>Try again</button>
          </div>}

          {!snapshot.loading && !snapshot.error && (
            <>
              <dl className="stats-metrics">
                <Metric label="Active study time" value={duration(total.elapsed_ms)} />
                <Metric label="Avg. per question view" value={total.seen ? duration(total.questionMs / total.seen) : '—'} />
                <Metric label="Answers submitted" value={total.answered} />
                <Metric label="Unique questions answered" value={total.unique} />
                <Metric label="Correct" value={total.correct} />
                <Metric label="Incorrect" value={total.answered - total.correct} />
                <Metric label="Accuracy" value={accuracy(total.correct, total.answered)} />
                <Metric label="Guessed" value={total.guessed} />
                <Metric label="Questions reviewed" value={total.reviewed} />
                <Metric label="Question views" value={total.seen} />
                <Metric label="Page openings" value={total.opens} />
                <Metric label="Recall reveals" value={total.recalls} />
                <Metric label="Rounds completed" value={total.completed} />
                <Metric label="Mock finals finished" value={mock.completed} />
                <Metric label="Mock finals unfinished" value={Math.max(0, mock.started - mock.completed)} />
                <Metric label="Resets" value={total.resets} />
              </dl>
              <p className="stats-note">{noActivity ? 'Study activity will appear here as you go. ' : ''}
                Active time pauses while the tab is hidden or after two minutes idle.
              </p>
              <section className="stats-section" aria-labelledby="mode-stats">
                <h2 id="mode-stats">By study mode</h2>
                <div className="stats-table-wrap" tabIndex={0} role="region" aria-label="Study mode data">
                  <table className="stats-table">
                    <thead><tr><th scope="col">Mode</th><th scope="col">Time</th><th scope="col">Opens</th>
                      <th scope="col">Answers</th><th scope="col">Accuracy</th><th scope="col">Completed</th></tr></thead>
                    <tbody>
                      {modes.map(([mode, label, entry]) => (
                        <tr key={mode}><th scope="row">{label}</th><td>{duration(entry.elapsed_ms)}</td>
                          <td>{number.format(entry.opens)}</td><td>{number.format(entry.answered)}</td>
                          <td>{accuracy(entry.correct, entry.answered)}</td><td>{number.format(entry.completed)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
          <section className="stats-section" aria-labelledby="progress-stats">
            <h2 id="progress-stats">Current progress</h2>
            <CourseProgress selected={selected} progress={progress} rows={rows} now={now} />
          </section>
          {!snapshot.loading && !snapshot.error && course && <QuestionBreakdown course={course} rows={rows} />}
        </div>
      </section>
    </main>
  );
}
