import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import type { HistoryEntry } from '../types';

export default function History({ userId }: { userId?: string }) {
  const [filterUser, setFilterUser] = useState<string>();
  const [rows, setRows] = useState<HistoryEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (user?: string, beforeVersion?: number) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    if (beforeVersion === undefined) {
      setRows([]);
      setHasMore(false);
    }
    try {
      const result = await api.history(signal, user, beforeVersion);
      if (signal.aborted) return;
      setRows(previous => [...previous, ...result.rows]);
      setHasMore(result.hasMore);
    } catch (error: unknown) {
      if (!signal.aborted) setError(errorMessage(error));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);

  function selectScope(next?: string) {
    if (next === filterUser) return;
    setFilterUser(next);
    void load(next);
  }

  return <section className="placement-history" aria-label="Audit history">
    <div className="history-heading">
      <div>
        <h2>Placement history</h2>
        <p role="status">{busy ? 'Loading history…' : error ? '' :
          rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'placement' : 'placements'}${hasMore ? ' loaded' : ''}.` :
            filterUser ? 'You haven’t placed any pixels yet.' : 'No placements yet.'}</p>
      </div>
      <div className="controls">
        <div className="controls history-scope" role="group" aria-label="Placement history scope">
          <button type="button" aria-pressed={!filterUser} onClick={() => selectScope()}>All</button>
          <button type="button" aria-pressed={Boolean(filterUser)} disabled={!userId}
            title={userId ? undefined : 'Sign in to view your placements.'}
            onClick={() => selectScope(userId)}>Mine</button>
        </div>
        <button type="button" onClick={() => void load(filterUser)} disabled={busy}>Refresh history</button>
      </div>
    </div>
    <div className="table-scroll"><table>
      <caption>Accepted placements, newest first</caption>
      <thead><tr><th>Version</th><th>User</th><th>Coordinate</th><th>Color</th><th>Time</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td>{row.version}</td><td>{row.username}</td><td>{row.x}, {row.y}</td>
        <td>{row.color}</td><td>{new Date(row.created_at).toLocaleString()}</td>
      </tr>)}</tbody>
    </table></div>
    {error && <p role="alert">{error}</p>}
    {hasMore && <button className="history-more" type="button" disabled={busy}
      onClick={() => void load(filterUser, rows.at(-1)?.version)}>Load older placements</button>}
  </section>;
}
