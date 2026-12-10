import { useEffect, useMemo, useRef, useState } from 'react';
import { loadCommunityStatistics } from './backend';
import { courses } from './courses';
import { duration } from './StatisticsPage';
import { usePageOpening } from './study-activity';

const modes = [
  ['practice', 'Practice'], ['retry', 'Focused retry'], ['due', 'Scheduled review'], ['mock', 'Mock final'],
];
const metrics = [
  { id: 'elapsed_ms', label: 'Active study time', format: 'time', perQuestion: true },
  { id: 'average_question_ms', label: 'Avg. per question view', format: 'time', perQuestion: true, sample: 'Views' },
  { id: 'answered', label: 'Answers submitted', perQuestion: true },
  { id: 'unique_answered', label: 'Unique questions answered' },
  { id: 'correct', label: 'Correct', perQuestion: true },
  { id: 'incorrect', label: 'Incorrect', perQuestion: true },
  { id: 'accuracy', label: 'Accuracy', format: 'percent', perQuestion: true, sample: 'Answers' },
  { id: 'guessed', label: 'Guessed', perQuestion: true, modes: ['practice', 'retry', 'due'] },
  { id: 'reviewed', label: 'Questions reviewed', perQuestion: true },
  { id: 'seen', label: 'Question views', perQuestion: true },
  { id: 'opens', label: 'Page openings' },
  { id: 'recalls', label: 'Recall reveals', perQuestion: true, modes: ['practice', 'retry', 'due'] },
  { id: 'completed', label: 'Rounds completed', modes: ['practice', 'retry', 'due'] },
  { id: 'mock_completed', label: 'Mock finals finished', modes: ['mock'] },
  { id: 'mock_unfinished', label: 'Mock finals unfinished', modes: ['mock'] },
  { id: 'best_mock', label: 'Best tracked mock', format: 'percent', modes: ['mock'] },
  { id: 'resets', label: 'Resets', modes: ['practice', 'mock'] },
  { id: 'saved_answers', label: 'Saved practice answers', perQuestion: true, modes: ['practice'] },
];
const number = new Intl.NumberFormat();
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const pageSize = 25;

function formatValue(metric, value) {
  if (value === null || value === undefined) return '—';
  if (metric.format === 'time') return duration(Number(value));
  if (metric.format === 'percent') return percent.format(Number(value) / 100);
  return number.format(value);
}

function Leaderboard({ metric, filters, onClose }) {
  const dialog = useRef(null);
  const [offset, setOffset] = useState(0);
  const [request, setRequest] = useState(0);
  const [snapshot, setSnapshot] = useState({ status: 'loading' });

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    loadCommunityStatistics({ ...filters, metric: metric.id, offset }, controller.signal).then(data => {
      if (!controller.signal.aborted) setSnapshot({ status: 'ready', ...data });
    }).catch(() => {
      if (!controller.signal.aborted) setSnapshot({ status: 'error' });
    });
    return () => controller.abort();
  }, [filters, metric.id, offset, request]);

  function changePage(next) {
    setSnapshot({ status: 'loading' });
    setOffset(next);
  }

  return (
    <dialog className="panel stats-leaderboard" ref={dialog} aria-labelledby="leaderboard-heading" onClose={onClose}>
      <header className="stats-section-header">
        <div>
          <h2 id="leaderboard-heading">{metric.label}</h2>
          <p>Leaderboard</p>
        </div>
        <button className="secondary" onClick={() => dialog.current.close()}>Close</button>
      </header>
      {snapshot.status === 'loading' && <p className="stats-note" role="status">Loading leaderboard…</p>}
      {snapshot.status === 'error' && (
        <div className="quiz-actions">
          <p className="stats-note" role="alert">Couldn’t load this leaderboard.</p>
          <button className="secondary" onClick={() => {
            setSnapshot({ status: 'loading' });
            setRequest(current => current + 1);
          }}>Try again</button>
        </div>
      )}
      {snapshot.status === 'ready' && (
        <>
          {snapshot.rows.length ? (
            <table className="stats-table">
              <thead><tr>
                <th scope="col">Rank</th><th scope="col">Participant</th><th scope="col">Value</th>
                {metric.sample && <th scope="col">{metric.sample}</th>}
              </tr></thead>
              <tbody>
                {snapshot.rows.map(row => (
                  <tr key={row.label} data-self={row.is_self || undefined}>
                    <td>{number.format(row.rank)}</td>
                    <th scope="row">{row.is_self ? 'You' : row.label}</th>
                    <td>{formatValue(metric, row.value)}</td>
                    {metric.sample && <td>{number.format(row.sample_count)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="stats-note">No recorded values for this statistic.</p>}
          {(snapshot.total > pageSize || offset > 0) && (
            <div className="stats-leaderboard-pages">
              <button className="secondary" disabled={offset === 0} onClick={() => changePage(offset - pageSize)}>Previous</button>
              <span>{offset + 1}–{Math.min(offset + pageSize, snapshot.total)} of {number.format(snapshot.total)}</span>
              <button className="secondary" disabled={offset + pageSize >= snapshot.total}
                onClick={() => changePage(offset + pageSize)}>Next</button>
            </div>
          )}
        </>
      )}
    </dialog>
  );
}

export function TotalStatisticsPage({ statistics }) {
  const [courseSlug, setCourseSlug] = useState('');
  const [mode, setMode] = useState('');
  const [bank, setBank] = useState('');
  const [question, setQuestion] = useState('');
  const [metric, setMetric] = useState(null);
  const [request, setRequest] = useState(0);
  const [snapshot, setSnapshot] = useState({ status: 'loading' });
  const course = courses.find(item => item.slug === courseSlug);
  const version = bank === 'extreme' ? course?.extremeCourse?.version : bank === 'official' || (question && !course?.extremeCourse)
    ? course?.version : undefined;
  const filters = useMemo(() => ({ course: courseSlug, mode, question, version }), [courseSlug, mode, question, version]);
  usePageOpening(statistics, undefined, 'statistics');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        await statistics.sync();
        if (controller.signal.aborted) return;
        const data = await loadCommunityStatistics(filters, controller.signal);
        if (!controller.signal.aborted) setSnapshot({ status: 'ready', ...data });
      } catch {
        if (!controller.signal.aborted) setSnapshot({ status: 'error' });
      }
    }
    void load();
    return () => controller.abort();
  }, [statistics, filters, request]);

  function changeFilter(setter, next) {
    setSnapshot({ status: 'loading' });
    setter(next);
  }

  const visibleMetrics = metrics.filter(item => (!question || item.perQuestion) && (!mode || !item.modes || item.modes.includes(mode)));
  return (
    <main className="shell shell--quiz shell--statistics">
      <section className="statistics" aria-labelledby="total-statistics-heading">
        <header className="quiz-header">
          <a href="#" className="text-button">All courses</a>
          <a href="#statistics" className="text-button">My statistics</a>
        </header>
        <div className="panel stats-panel">
          <h1 id="total-statistics-heading">Total statistics</h1>
          <div className="stats-filters">
            <label className="stats-sort">Course
              <select value={courseSlug} onChange={event => {
                setQuestion('');
                setBank('');
                changeFilter(setCourseSlug, event.target.value);
              }}>
                <option value="">All courses</option>
                {courses.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
              </select>
            </label>
            <label className="stats-sort">Mode
              <select value={mode} onChange={event => changeFilter(setMode, event.target.value)}>
                <option value="">All modes</option>
                {modes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {course?.extremeCourse && (
              <label className="stats-sort">Question bank
                <select value={bank} onChange={event => changeFilter(setBank, event.target.value)}>
                  <option value="">Both banks</option>
                  <option value="official">Official</option>
                  <option value="extreme">Extreme Challenge</option>
                </select>
              </label>
            )}
            {course && (
              <label className="stats-sort">Question
                <select value={question} onChange={event => changeFilter(setQuestion, event.target.value)}>
                  <option value="">All questions</option>
                  {course.questions.map(item => (
                    <option key={item.id} value={item.id}>#{item.id} {item.topic || item.prompt.slice(0, 65)}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {snapshot.status === 'loading' && <p className="stats-note" role="status">Loading totals…</p>}
          {snapshot.status === 'error' && (
            <div className="quiz-actions">
              <p className="stats-note" role="alert">Couldn’t load total statistics.</p>
              <button className="secondary" onClick={() => {
                setSnapshot({ status: 'loading' });
                setRequest(current => current + 1);
              }}>Try again</button>
            </div>
          )}
          {snapshot.status === 'ready' && (
            <>
              <p className="stats-note">
                {number.format(snapshot.participants)} {snapshot.participants === 1 ? 'participant' : 'participants'}
                {' · '}Updated {date.format(new Date(snapshot.updated_at))}
              </p>
              <div className="stats-metrics stats-metric-links">
                {visibleMetrics.map(item => (
                  <button className="secondary" key={item.id} aria-haspopup="dialog" onClick={() => setMetric(item)}>
                    <span>{item.label}</span>
                    <strong>{formatValue(item, snapshot.metrics[item.id])}</strong>
                  </button>
                ))}
              </div>
              <p className="stats-note">
                Select a statistic to open its anonymous leaderboard. Saved practice answers include older progress.
                Activity totals use recorded activity.
              </p>
            </>
          )}
        </div>
      </section>
      {metric && <Leaderboard metric={metric} filters={filters} onClose={() => setMetric(null)} />}
    </main>
  );
}
