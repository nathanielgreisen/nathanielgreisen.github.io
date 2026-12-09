import { recordStatistics, loadStatistics } from './backend';

const idleLimit = 120_000;
const batchSize = 64;
const site = { slug: 'site', version: 0 };

export function createStatistics(userId) {
  const prefix = `finals-stat:${userId}:`;
  const metrics = new Map();
  const queued = new Map();
  const timers = new Set();
  let accessToken;
  let lastInput = performance.now();
  let sending;

  function record(course = site, mode, values, questionId = '') {
    const key = JSON.stringify([course.slug, course.version, mode, questionId]);
    const row = metrics.get(key) ?? { course: course.slug, bank_version: course.version, mode, question_id: questionId };
    for (const [field, value] of Object.entries(values)) {
      row[field] = field === 'best' ? Math.max(row[field] ?? 0, value) : (row[field] ?? 0) + value;
    }
    metrics.set(key, row);
  }

  function stage() {
    for (const sample of timers) sample();
    const rows = [...metrics.values()];
    metrics.clear();
    for (let start = 0; start < rows.length; start += batchSize) {
      const batch = crypto.randomUUID();
      const data = rows.slice(start, start + batchSize);
      queued.set(batch, data);
      try { localStorage.setItem(prefix + batch, JSON.stringify(data)); } catch { /* Keep the in-memory copy. */ }
    }
  }

  function restore() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(prefix)) continue;
        const batch = key.slice(prefix.length);
        const value = localStorage.getItem(key);
        if (!queued.has(batch) && value) queued.set(batch, JSON.parse(value));
      }
    } catch { /* Other batches can still be sent. */ }
  }

  async function deliver(batch, data, keepalive) {
    if (!accessToken) return false;
    try {
      await recordStatistics(accessToken, batch, data, keepalive);
      queued.delete(batch);
      try { localStorage.removeItem(prefix + batch); } catch { /* Duplicate batches are safe to replay. */ }
      return true;
    } catch {
      return false;
    }
  }

  async function sync() {
    stage();
    if (sending) await sending;
    if (sending) return sending;
    restore();
    sending = (async () => {
      for (const [batch, data] of queued) {
        if (!await deliver(batch, data, false)) break;
      }
    })();
    try { await sending; } finally { sending = null; }
  }

  function flushOnExit() {
    stage();
    const first = queued.entries().next().value;
    if (first) void deliver(first[0], first[1], true);
  }

  function trackTime(course, mode, questionId) {
    let last = performance.now();
    let visible = !document.hidden;
    const sample = () => {
      const now = performance.now();
      const elapsed = visible ? Math.max(0, Math.round(Math.min(now, lastInput + idleLimit) - last)) : 0;
      last = now;
      visible = !document.hidden;
      if (elapsed) record(course, mode, { elapsed_ms: elapsed }, questionId);
    };
    timers.add(sample);
    document.addEventListener('visibilitychange', sample);
    return () => {
      sample();
      timers.delete(sample);
      document.removeEventListener('visibilitychange', sample);
    };
  }

  function activate() {
    const markInput = () => { lastInput = performance.now(); };
    const activity = () => {
      // Sample before resetting the idle clock so an idle gap cannot be counted.
      if (performance.now() - lastInput > idleLimit) for (const sample of timers) sample();
      markInput();
    };
    const inputs = ['pointerdown', 'keydown', 'wheel'];
    inputs.forEach(event => window.addEventListener(event, activity, { passive: true }));
    window.addEventListener('focus', activity);
    window.addEventListener('online', sync);
    window.addEventListener('pagehide', flushOnExit);
    const flushHidden = () => { if (document.hidden) flushOnExit(); };
    document.addEventListener('visibilitychange', flushHidden);
    const interval = window.setInterval(sync, 20_000);
    void sync();
    return () => {
      flushOnExit();
      inputs.forEach(event => window.removeEventListener(event, activity));
      window.removeEventListener('focus', activity);
      window.removeEventListener('online', sync);
      window.removeEventListener('pagehide', flushOnExit);
      document.removeEventListener('visibilitychange', flushHidden);
      window.clearInterval(interval);
    };
  }

  return {
    activate,
    record,
    sync,
    trackTime,
    setAccessToken: token => { accessToken = token; },
    load: async () => { await sync(); return loadStatistics(); },
  };
}
