import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent, RefObject } from 'react';
import type { Color } from '../palette';
import SettingsPopup from './SettingsPopup';

const canvasTools = [
  { id: 'pen', label: 'Pen', shortcut: '1', requiresCanvas: false },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: '2', requiresCanvas: true },
  { id: 'zoom', label: 'Zoom', shortcut: '3', requiresCanvas: false },
  { id: 'history', label: 'History', shortcut: '4', requiresCanvas: true },
] as const;

export type CanvasTool = (typeof canvasTools)[number]['id'];

interface Point { x: number; y: number }
interface ClientPoint { clientX: number; clientY: number }

interface Drag {
  id: number; startX: number; startY: number;
  originalX: number; originalY: number; moved: boolean; tool: CanvasTool;
}

function viewportPoint(viewport: HTMLDivElement, event: ClientPoint): Point {
  const bounds = viewport.getBoundingClientRect();
  return { x: event.clientX - bounds.left - viewport.clientLeft,
    y: event.clientY - bounds.top - viewport.clientTop };
}

function pinchBetween(touches: Map<number, Point>) {
  const [first, second] = touches.values();
  if (!first || !second) return null;
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
  };
}

const initialView = { zoom: 1, x: 0, y: 0 };

function useCanvasPreference(key: string, defaultValue: boolean) {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === 'true' || (stored !== 'false' && defaultValue);
    } catch {
      return defaultValue;
    }
  });

  function save(next: boolean) {
    setValue(next);
    try {
      localStorage.setItem(key, String(next));
    } catch {
      // Keep the setting active when browser storage is unavailable.
    }
  }

  return [value, save] as const;
}

export default function CanvasView({
  canvasRef, width, height, disabled, tool, color, ready, historyLink, onToolChange, onSelectPixel,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  width: number; height: number; disabled: boolean; tool: CanvasTool; ready: boolean;
  color: Color;
  historyLink?: string;
  onToolChange: (tool: CanvasTool) => void;
  onSelectPixel: (x: number, y: number) => void;
}) {
  const [{ zoom, x: panX, y: panY }, setView] = useState(initialView);
  const [showGrid, setShowGrid] = useCanvasPreference('pixel-war.show-grid', true);
  const [showPenPreview, setShowPenPreview] = useCanvasPreference('pixel-war.show-pen-preview', false);
  const [hoveredPixel, setHoveredPixel] = useState<Point | null>(null);
  const hoverPointer = useRef<ClientPoint | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const touches = useRef(new Map<number, Point>());
  const zooming = tool === 'zoom';
  const pickingColor = tool === 'eyedropper';
  const inspectingHistory = tool === 'history';
  const previewEnabled = showPenPreview && ready && tool === 'pen';

  const pixelAt = useCallback(({ clientX, clientY }: ClientPoint) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    const x = Math.floor((clientX - rect.left) * width / rect.width);
    const y = Math.floor((clientY - rect.top) * height / rect.height);
    return x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null;
  }, [canvasRef, width, height]);

  const clearHover = useCallback(() => {
    hoverPointer.current = null;
    setHoveredPixel(null);
  }, []);

  const updateHover = useCallback((pointer: ClientPoint) => {
    hoverPointer.current = pointer;
    const pixel = pixelAt(pointer);
    setHoveredPixel(previous => previous?.x === pixel?.x && previous?.y === pixel?.y ? previous : pixel);
  }, [pixelAt]);

  const selectTool = useCallback((next: CanvasTool) => {
    if (next !== tool) clearHover();
    onToolChange(next);
  }, [clearHover, onToolChange, tool]);

  useEffect(() => {
    if (!previewEnabled) return;
    function refreshHover() {
      const pointer = hoverPointer.current;
      if (!pointer) return;
      if (document.elementFromPoint(pointer.clientX, pointer.clientY) === canvasRef.current) updateHover(pointer);
      else clearHover();
    }
    window.addEventListener('scroll', refreshHover, true);
    window.addEventListener('resize', refreshHover);
    return () => {
      window.removeEventListener('scroll', refreshHover, true);
      window.removeEventListener('resize', refreshHover);
    };
  }, [canvasRef, clearHover, previewEnabled, updateHover]);

  const zoomAt = useCallback((factor: number, anchor: Point, destination = anchor) => {
    setView(view => {
      const nextZoom = Math.min(8, Math.max(0.5, view.zoom * factor));
      const ratio = nextZoom / view.zoom;
      return { zoom: nextZoom, x: destination.x - (anchor.x - view.x) * ratio,
        y: destination.y - (anchor.y - view.y) * ratio };
    });
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!zooming || !viewport) return;
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY) return;
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, viewportPoint(viewport, event));
    };
    viewport.addEventListener('wheel', wheel, { passive: false });
    return () => viewport.removeEventListener('wheel', wheel);
  }, [zooming, zoomAt]);

  useEffect(() => {
    function selectToolWithKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, select, textarea'))) return;

      const selection = canvasTools.find(candidate => candidate.shortcut === event.key);
      if (!selection || (selection.requiresCanvas && !ready)) return;
      event.preventDefault();
      selectTool(selection.id);
    }
    window.addEventListener('keydown', selectToolWithKey);
    return () => window.removeEventListener('keydown', selectToolWithKey);
  }, [selectTool, ready]);

  function zoomWithKeys(event: ReactKeyboardEvent<HTMLDivElement>) {
    const viewport = viewportRef.current;
    if (!zooming || !viewport || !['+', '=', '-'].includes(event.key)) return;
    event.preventDefault();
    zoomAt(event.key === '-' ? 0.8 : 1.25, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 });
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (touches.current.size && event.pointerType !== 'touch')) return;
    clearHover();
    const viewport = event.currentTarget;
    if (zooming && event.pointerType === 'touch') {
      if (touches.current.size >= 2) return;
      touches.current.set(event.pointerId, viewportPoint(viewport, event));
      if (touches.current.size === 2) {
        drag.current = null;
        viewport.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (drag.current) return;
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY,
      originalX: panX, originalY: panY, moved: false, tool };
    viewport.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (zooming && touches.current.has(event.pointerId)) {
      const previous = pinchBetween(touches.current);
      touches.current.set(event.pointerId, viewportPoint(event.currentTarget, event));
      const next = pinchBetween(touches.current);
      if (previous?.distance && next?.distance) {
        zoomAt(next.distance / previous.distance, previous.center, next.center);
        return;
      }
    }
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    if (Math.hypot(dx, dy) > 4) active.moved = true;
    if (active.moved) setView(view => ({ ...view, x: active.originalX + dx, y: active.originalY + dy }));
  }

  function up(event: PointerEvent<HTMLDivElement>) {
    touches.current.delete(event.pointerId);
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    const moved = active.moved || Math.hypot(
      event.clientX - active.startX, event.clientY - active.startY,
    ) > 4;
    if (moved || active.tool !== tool) return;
    if (zooming) {
      zoomAt(event.shiftKey ? 0.8 : 1.25, viewportPoint(event.currentTarget, event));
      return;
    }
    if (disabled) return;
    const pixel = pixelAt(event);
    if (pixel) onSelectPixel(pixel.x, pixel.y);
  }

  function previewAt(event: PointerEvent<HTMLCanvasElement>) {
    if (!previewEnabled || event.pointerType === 'touch' || event.buttons !== 0 || drag.current) return;
    updateHover({ clientX: event.clientX, clientY: event.clientY });
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    touches.current.delete(event.pointerId);
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function shift(x: number, y: number) {
    clearHover();
    setView(view => ({ ...view, x: view.x + x, y: view.y + y }));
  }

  // Keep the lines thin even when the canvas is zoomed in.
  const gridLine = `rgba(0, 0, 0, 0.14) ${0.75 / zoom}px, transparent 0`;

  return <div onKeyDown={zoomWithKeys}>
    <p className="tool-instructions" aria-live="polite">{zooming ? 'Click to zoom in. Shift-click to zoom out. Scroll, pinch, or use + and − to zoom.' :
      inspectingHistory ? 'Click a pixel to view its history.' :
      pickingColor ? 'Click a pixel to pick its color.' : 'Click to place.'}{' '}Drag to pan.</p>
    <div className="canvas-toolbar">
      <div className="canvas-tools" role="group" aria-label="Canvas tools">
        <span>Tools</span>
        {canvasTools.map(({ id, label, shortcut, requiresCanvas }) =>
          <button key={id} type="button" aria-pressed={tool === id} aria-keyshortcuts={shortcut}
            disabled={requiresCanvas && !ready} onClick={() => selectTool(id)}>
            {label}<kbd aria-hidden="true">{shortcut}</kbd>
          </button>)}
        {zooming && <span>{zoom.toFixed(2)}×</span>}
        {historyLink && <a href={historyLink}>View pixel history</a>}
      </div>
      <SettingsPopup showGrid={showGrid} onShowGridChange={setShowGrid} showPenPreview={showPenPreview}
        onShowPenPreviewChange={visible => { clearHover(); setShowPenPreview(visible); }} />
    </div>
    <div className="viewport" ref={viewportRef} role="group" aria-label="Canvas view"
      tabIndex={zooming ? 0 : undefined} style={zooming ? { cursor: 'zoom-in' } : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={cancel} onLostPointerCapture={cancel}>
      <div className="canvas-transform"
        style={{ transform: `translate(${panX}px, ${panY}px) scale(${zoom})` }}>
        <canvas ref={canvasRef} width={width} height={height} className="pixel-canvas"
          style={pickingColor || inspectingHistory ? { cursor: 'crosshair' } : undefined}
          onPointerEnter={previewAt} onPointerMove={previewAt} onPointerLeave={clearHover}
          aria-label={inspectingHistory ? 'Shared pixel canvas. Use the coordinate inputs below to view pixel history.' :
            pickingColor ? 'Shared pixel canvas. Use the coordinate inputs below to pick a color.' :
              'Shared pixel canvas. Use coordinate inputs below for keyboard placement.'} />
        {previewEnabled && hoveredPixel && <div className="pen-preview" aria-hidden="true" style={{
          left: `${100 * hoveredPixel.x / width}%`, top: `${100 * hoveredPixel.y / height}%`,
          width: `${100 / width}%`, height: `${100 / height}%`, backgroundColor: color,
        }} />}
        {showGrid && <div className="pixel-grid" aria-hidden="true" style={{
          backgroundImage: `linear-gradient(to right, ${gridLine}), linear-gradient(to bottom, ${gridLine})`,
          backgroundSize: `${100 / width}% ${100 / height}%`,
        }} />}
      </div>
    </div>
    <div className="controls canvas-navigation" role="group" aria-label="Canvas navigation">
      <button type="button" onClick={() => shift(-50, 0)} aria-label="Move canvas left">←</button>
      <button type="button" onClick={() => shift(0, -50)} aria-label="Move canvas up">↑</button>
      <button type="button" onClick={() => shift(0, 50)} aria-label="Move canvas down">↓</button>
      <button type="button" onClick={() => shift(50, 0)} aria-label="Move canvas right">→</button>
      <button type="button" onClick={() => { clearHover(); setView(initialView); }}>Reset view</button>
    </div>
  </div>;
}
