import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage } from './api';
import { readEvent } from './types';
import type { Pixel, PixelEvent, Snapshot } from './types';
import { supabase } from './supabase';

export function useCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const acceptRef = useRef<(event: PixelEvent) => void>(() => {});
  const syncRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState('Connecting…');
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState({ width: 100, height: 100 });
  const [emptyPixels, setEmptyPixels] = useState<number | null>(null);

  useEffect(() => {
    let disposed = false;
    let current: Snapshot | null = null;
    const coloredPixels = new Set<number>();
    let pending: PixelEvent[] = [];
    let syncing = false;
    let syncAgain = false;
    let connected = false;
    let gapTimer: ReturnType<typeof setTimeout> | undefined;

    function paintPixel(context: CanvasRenderingContext2D, pixel: Pixel, width: number) {
      const index = pixel.y * width + pixel.x;
      if (pixel.color === '#FFFFFF') coloredPixels.delete(index);
      else coloredPixels.add(index);
      context.fillStyle = pixel.color;
      context.fillRect(pixel.x, pixel.y, 1, 1);
    }

    function drawSnapshot(value: Snapshot) {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error('Canvas element is missing.');
      const { width, height } = value;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas drawing is unsupported.');
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, width, height);
      coloredPixels.clear();
      value.pixels.forEach(pixel => paintPixel(context, pixel, width));
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      setEmptyPixels(width * height - coloredPixels.size);
    }

    function drawEvent(event: PixelEvent) {
      if (!current || event.x >= current.width || event.y >= current.height) {
        throw new Error('Event coordinate is outside the canvas.');
      }
      const context = canvasRef.current?.getContext('2d');
      if (!context) throw new Error('Canvas drawing is unsupported.');
      paintPixel(context, event, current.width);
      setEmptyPixels(current.width * current.height - coloredPixels.size);
      current.version = event.version;
    }

    async function sync() {
      if (disposed) return;
      if (syncing) { syncAgain = true; return; }
      syncing = true;
      let gap = false;
      try {
        const next = await api.snapshot();
        if (disposed) return;
        drawSnapshot(next); current = next;
        const queued = pending.sort((a, b) => a.version - b.version);
        pending = [];
        for (const event of queued) {
          if (event.version <= current.version) continue;
          if (event.version !== current.version + 1) {
            pending.push(event); gap = true; continue;
          }
          drawEvent(event);
        }
        setReady(true);
        setStatus(connected ? 'Live' : 'Polling; reconnecting…');
      } catch (error: unknown) {
        if (!disposed) { setStatus(errorMessage(error)); setReady(false); }
      } finally {
        syncing = false;
        if (!disposed && syncAgain) {
          syncAgain = false; void sync();
        } else if (!disposed && gap) {
          clearTimeout(gapTimer);
          gapTimer = setTimeout(() => void sync(), 1000);
        }
      }
    }

    function accept(event: PixelEvent) {
      if (disposed) return;
      if (syncing || !current) { pending.push(event); return; }
      if (event.version <= current.version) return;
      if (event.version !== current.version + 1) {
        pending.push(event); void sync(); return;
      }
      drawEvent(event);
    }

    acceptRef.current = accept;
    syncRef.current = () => { void sync(); };
    const channel = supabase.channel(`pixel-war-board-${crypto.randomUUID()}`)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'pixel_war_placements', filter: 'canvas_id=eq.1',
      }, payload => {
        if (disposed) return;
        try { accept(readEvent({ ...payload.new, type: 'pixel' })); }
        catch (error: unknown) { setStatus(errorMessage(error)); void sync(); }
      })
      .subscribe(state => {
        if (disposed) return;
        connected = state === 'SUBSCRIBED';
        if (connected) void sync();
        else setStatus('Reconnecting…');
      });
    void sync();
    const interval = setInterval(() => void sync(), 15000);
    const onVisible = () => { if (document.visibilityState === 'visible') void sync(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      clearTimeout(gapTimer); clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
      acceptRef.current = () => {}; syncRef.current = () => {};
    };
  }, []);

  const accept = useCallback((event: PixelEvent) => acceptRef.current(event), []);
  const resync = useCallback(() => syncRef.current(), []);
  return { canvasRef, status, ready, size, emptyPixels, accept, resync };
}
