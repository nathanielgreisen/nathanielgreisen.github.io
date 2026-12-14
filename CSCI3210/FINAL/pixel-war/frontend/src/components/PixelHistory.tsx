import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../api';
import type { HistoryEntry, Pixel } from '../types';

export default function PixelHistory({ id, pixel }: { id: string; pixel: Pick<Pixel, 'x' | 'y'> }) {
  const [rows, setRows] = useState<HistoryEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (afterVersion = 0) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    if (afterVersion === 0) {
      setRows([]);
      setHasMore(false);
    }
    try {
      const result = await api.pixelHistory(pixel.x, pixel.y, afterVersion, signal);
      if (signal.aborted) return;
      setRows(previous => [...previous, ...result.rows]);
      setHasMore(result.hasMore);
    } catch (error: unknown) {
      if (!signal.aborted) setError(errorMessage(error));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }, [pixel]);

  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);

  return <section className="pixel-history" id={id} aria-label="Pixel history" tabIndex={-1}>
    <h2>Pixel ({pixel.x}, {pixel.y}) history</h2>
    {rows.length > 0 && <ol className="pixel-history-list" aria-label="Changes, oldest first" tabIndex={0}>
      {rows.map(row => <li key={row.id}>
        <strong>{row.username}</strong>
        <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString()}</time>
        <span className="history-color">
          <span aria-hidden="true" style={{ backgroundColor: row.color }} />{row.color}
        </span>
      </li>)}
    </ol>}
    <p role="status">{busy ? 'Loading pixel history…' : error ? '' :
      rows.length === 0 ? 'No changes recorded for this pixel.' :
        `${rows.length} ${rows.length === 1 ? 'change' : 'changes'}${hasMore ? ' loaded' : ''}.`}</p>
    {error && <p role="alert">{error}</p>}
    {(hasMore || error) && <button type="button" disabled={busy}
      onClick={() => void load(rows.at(-1)?.version)}>{error ? 'Retry' : 'Load more'}</button>}
  </section>;
}
