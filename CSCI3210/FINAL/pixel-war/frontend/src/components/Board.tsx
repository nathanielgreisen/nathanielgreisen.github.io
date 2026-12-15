import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorMessage } from '../api';
import { useAuth } from '../auth';
import { useCanvas } from '../useCanvas';
import { parseColor, recentColorLimit } from '../palette';
import type { Color } from '../palette';
import type { CanvasInfo, Pixel } from '../types';
import CanvasView from './CanvasView';
import type { CanvasTool } from './CanvasView';
import History from './History';
import Leaderboard from './Leaderboard';
import Palette from './Palette';
import PixelHistory from './PixelHistory';

export default function Board() {
  const { session, clear } = useAuth();
  const { canvasRef, status, ready, size: { width, height }, emptyPixels, accept, resync } = useCanvas();
  const [info, setInfo] = useState<CanvasInfo | null>(null);
  const [color, setColor] = useState<Color>('#FF4500');
  const [recentColors, setRecentColors] = useState<Color[]>([]);
  const [tool, setTool] = useState<CanvasTool>('pen');
  const [historyPixel, setHistoryPixel] = useState<Pick<Pixel, 'x' | 'y'> | null>(null);
  const historyId = useId();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [title, setTitle] = useState('');
  const disabled = !session || !ready || busy;
  const pickingColor = tool === 'eyedropper';
  const inspectingHistory = tool === 'history';
  const pixelSelectionDisabled = tool === 'zoom' || (tool === 'pen' ? disabled : !ready);

  useEffect(() => {
    const userId = session?.userId;
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function loadRecentColors(userId: string) {
      const colors = new Set<Color>();
      let beforeVersion: number | undefined;
      try {
        while (!signal.aborted && colors.size < recentColorLimit) {
          const { rows, hasMore } = await api.history(signal, { userId }, beforeVersion);
          for (const row of rows) colors.add(row.color);
          beforeVersion = rows.at(-1)?.version;
          if (!hasMore || beforeVersion === undefined) break;
        }
      } catch {
        // Retain any recent colors already loaded if a history request fails.
      }
      if (!signal.aborted) {
        setRecentColors(current => [...new Set([...current, ...colors])].slice(0, recentColorLimit));
      }
    }
    void loadRecentColors(userId);
    return () => controller.abort();
  }, [session?.userId]);

  useEffect(() => {
    let active = true;
    api.canvas().then(value => {
      if (active) { setInfo(value); setTitle(value.title); }
    }).catch((error: unknown) => {
      if (!active) return;
      setMessage(errorMessage(error));
      if (error instanceof ApiError && error.status === 401) clear();
    });
    return () => { active = false; };
  }, [session, clear, ready]);

  async function place(px: number, py: number) {
    if (disabled || inFlight.current) return;
    if (!Number.isInteger(px) || !Number.isInteger(py) || px < 0 || py < 0 ||
        px >= width || py >= height) {
      setMessage('Choose integer coordinates inside the canvas.'); return;
    }
    inFlight.current = true; setBusy(true); setMessage('Saving…');
    try {
      const result = await api.place({ x: px, y: py, color });
      const placedColor = result.event.color;
      setRecentColors(current => [placedColor, ...current.filter(value => value !== placedColor)].slice(0, recentColorLimit));
      accept(result.event);
      setMessage(result.realtime ? 'Pixel saved.' : 'Pixel saved; live delivery is recovering.');
    } catch (error: unknown) {
      setMessage(errorMessage(error));
      if (error instanceof ApiError && error.status === 401) clear();
      resync();
    } finally { inFlight.current = false; setBusy(false); }
  }

  function selectColor(value: Color) {
    setColor(value);
    if (pickingColor) setTool('pen');
  }

  function selectPixel(px: number, py: number) {
    if (pixelSelectionDisabled) return;
    if (tool === 'pen') {
      void place(px, py);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !Number.isInteger(px) || !Number.isInteger(py) ||
        px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) {
      setMessage('Choose integer coordinates inside the canvas.');
      return;
    }
    if (inspectingHistory) {
      setHistoryPixel({ x: px, y: py });
      return;
    }
    const data = canvas.getContext('2d')?.getImageData(px, py, 1, 1).data;
    const hex = data?.[3] === 255
      ? `#${Array.from(data.subarray(0, 3), channel => channel.toString(16).padStart(2, '0')).join('')}`
      : null;
    const pickedColor = parseColor(hex);
    if (!pickedColor) {
      setMessage('Could not read that pixel’s color.');
      return;
    }
    selectColor(pickedColor);
    setMessage(`Picked ${pickedColor}.`);
  }

  function exportPng() {
    if (!ready || !canvasRef.current) return;
    canvasRef.current.toBlob(blob => {
      if (!blob) {
        setMessage('Could not export the canvas as a PNG.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pixel-war.png';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    try { setInfo(await api.rename(title)); setMessage('Canvas renamed.'); }
    catch (error: unknown) {
      setMessage(errorMessage(error));
      if (error instanceof ApiError && error.status === 401) clear();
    } finally { setBusy(false); }
  }

  return <section className="board" aria-label="Pixel board">
    <div className="board-heading">
      <div>
        <h2>{info?.title && info.title !== 'Pixel War' ? info.title : 'Canvas'}</h2>
        <div className="board-status">
          <p role="status">Connection: {status}</p>
          <p>{!session ? 'Sign in to place pixels. Viewing is public.' :
            !ready ? 'Pixel placement is unavailable until the canvas loads.' :
              busy ? '' : 'Ready to place a pixel.'}</p>
        </div>
      </div>
      <div className="controls">
        <button onClick={resync}>Reload canvas</button>
        <button onClick={exportPng} disabled={!ready}>Download PNG</button>
      </div>
    </div>
    <p className="board-message" role="status" aria-live="polite">{message}</p>
    <div className="board-layout">
      <section className="board-colors" aria-labelledby="colors-title">
        <h3 id="colors-title">Colors</h3>
        <Palette color={color} recentColors={recentColors} onChange={selectColor} />
      </section>
      <div className="board-canvas">
        <CanvasView canvasRef={canvasRef} width={width} height={height} disabled={pixelSelectionDisabled}
          tool={tool} color={color} ready={ready} onToolChange={setTool} onSelectPixel={selectPixel}
          historyLink={inspectingHistory && historyPixel ? `#${historyId}` : undefined} />
        <form className="coordinate-form" onSubmit={event => { event.preventDefault(); selectPixel(x, y); }}>
          <p>{tool === 'zoom' ? 'Choose Pen, Eyedropper, or History to use the coordinate inputs.' :
            inspectingHistory ? 'Keyboard alternative: enter a coordinate to view its history.' :
            pickingColor ? 'Keyboard alternative: enter a coordinate to pick its color.' :
              'Keyboard alternative: enter a coordinate and place the selected color.'}</p>
          <label>X <input type="number" required min={0} max={width - 1}
            step={1} value={x} onChange={e => setX(e.target.valueAsNumber)} /></label>
          <label>Y <input type="number" required min={0} max={height - 1}
            step={1} value={y} onChange={e => setY(e.target.valueAsNumber)} /></label>
          <button disabled={pixelSelectionDisabled}>{inspectingHistory ? 'View history' :
            pickingColor ? 'Pick color' : 'Place pixel'}</button>
        </form>
      </div>
      <div className="board-activity">
        {inspectingHistory && historyPixel && <PixelHistory key={`${historyPixel.x},${historyPixel.y}`}
          id={historyId} pixel={historyPixel} />}
        <Leaderboard />
        <p className="empty-pixels">Empty pixels: <strong>{emptyPixels?.toLocaleString() ?? '—'}</strong></p>
      </div>
    </div>
    {info?.can_rename && <form className="rename-form" onSubmit={event => void rename(event)}>
      <label>Canvas title <input required maxLength={80} value={title}
        onChange={e => setTitle(e.target.value)} /></label>
      <button disabled={busy}>Rename canvas</button>
    </form>}
    <History userId={session?.userId} username={session?.username} />
  </section>;
}
