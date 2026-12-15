import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import type { HistoryFilter } from '../api';
import type { HistoryEntry } from '../types';
import HistorySearch from './HistorySearch';

export default function History({ userId, username }: { userId?: string; username?: string }) {
  const [filter, setFilter] = useState<HistoryFilter>();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<HistoryEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const request = useRef<AbortController | null>(null);
  const mine = Boolean(filter && 'userId' in filter);
  const selectedUsername = filter && 'username' in filter ? filter.username : undefined;

  const load = useCallback(async (scope?: HistoryFilter, beforeVersion?: number) => {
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
      const result = await api.history(signal, scope, beforeVersion);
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

  function selectScope(next?: HistoryFilter) {
    setSearch(next && 'username' in next ? next.username : '');
    setFilter(next);
    void load(next);
  }

  function changeSearch(value: string) {
    if (!value && selectedUsername) selectScope();
    else setSearch(value);
  }

  return <section className="placement-history" aria-label="Audit history">
    <div className="history-heading">
      <div>
        <h2>Placement history</h2>
        <p role="status">{busy ? 'Loading history…' : error ? '' :
          rows.length > 0 ? `${rows.length} ${rows.length === 1 ? 'placement' : 'placements'}${hasMore ? ' loaded' : ''}.` :
            mine ? 'You haven’t placed any pixels yet.' :
              selectedUsername ? `No placements by ${selectedUsername} yet.` : 'No placements yet.'}</p>
      </div>
      <div className="controls">
        <div className="controls history-scope" role="group" aria-label="Placement history scope">
          <button type="button" aria-pressed={!filter} onClick={() => selectScope()}>All</button>
          <button type="button" aria-pressed={mine} disabled={!userId}
            title={userId ? undefined : 'Sign in to view your placements.'}
            onClick={() => userId && selectScope({ userId })}>Mine</button>
        </div>
        <button type="button" onClick={() => void load(filter)} disabled={busy}>Refresh history</button>
      </div>
    </div>
    <HistorySearch value={search} ownUsername={username} onChange={changeSearch}
      onSelect={name => selectScope({ username: name })} />
    <div className="table-scroll"><table>
      <caption>{selectedUsername ? `Placements by ${selectedUsername}, newest first` :
        mine ? 'Your placements, newest first' : 'Accepted placements, newest first'}</caption>
      <thead><tr><th>Version</th><th>User</th><th>Coordinate</th><th>Color</th><th>Time</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td>{row.version}</td><td>{row.username}</td><td>{row.x}, {row.y}</td>
        <td>{row.color}</td><td>{new Date(row.created_at).toLocaleString()}</td>
      </tr>)}</tbody>
    </table></div>
    {error && <p role="alert">{error}</p>}
    {hasMore && <button className="history-more" type="button" disabled={busy}
      onClick={() => void load(filter, rows.at(-1)?.version)}>Load older placements</button>}
  </section>;
}
