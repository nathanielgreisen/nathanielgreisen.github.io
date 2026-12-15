import { supabase } from './supabase';
import { readCanvas, readHistory, readLeaderboard, readPlacement, readSession, readSnapshot } from './types';
import type { Pixel, Session } from './types';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function rpc(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const status = error.code.startsWith('PT') ? Number(error.code.slice(2)) :
      error.code === '42501' ? 403 : error.code === '22P02' ? 400 : 503;
    throw new ApiError(status, error.message);
  }
  return data;
}

async function currentSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) return null;
  const identity = await rpc('pixel_war_identity');
  if (!identity || typeof identity !== 'object') throw new Error('Account profile is unavailable.');
  return readSession({ ...identity, token: data.session.access_token, userId: data.session.user.id });
}

const historyColumns = 'id,x,y,color,version,username,created_at';
const historyPageSize = 50;

export type HistoryFilter = { userId: string } | { username: string };

function readHistoryPage(data: unknown) {
  const rows = readHistory(data);
  return { rows: rows.slice(0, historyPageSize), hasMore: rows.length > historyPageSize };
}

export const api = {
  currentSession,
  register: async (username: string, email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { username }, emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}` },
    });
    if (error) throw new Error(error.code === 'unexpected_failure'
      ? 'Account creation failed. That username may already be in use.' : error.message);
    return data.session ? currentSession() : null;
  },
  login: async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new ApiError(401, error.message);
    const session = await currentSession();
    if (!session) throw new ApiError(401, 'Please sign in again.');
    return session;
  },
  logout: async () => {
    const { error } = await supabase.auth.signOut({ scope: 'global' });
    if (error) throw error;
  },
  canvas: async () => readCanvas(await rpc('pixel_war_canvas')),
  snapshot: async () => readSnapshot(await rpc('pixel_war_snapshot')),
  place: async (pixel: Pixel) => readPlacement(await rpc('pixel_war_place', {
    p_x: pixel.x, p_y: pixel.y, p_color: pixel.color,
  })),
  leaderboard: async () => readLeaderboard(await rpc('pixel_war_leaderboard')),
  history: async (signal: AbortSignal, filter?: HistoryFilter, beforeVersion?: number) => {
    let query = supabase.from('pixel_war_placements').select(historyColumns).eq('canvas_id', 1);
    if (filter) query = 'userId' in filter
      ? query.eq('user_id', filter.userId) : query.eq('username', filter.username);
    if (beforeVersion !== undefined) query = query.lt('version', beforeVersion);
    const { data, error } = await query.order('version', { ascending: false })
      .limit(historyPageSize + 1).abortSignal(signal);
    if (error) throw new Error(error.message);
    return readHistoryPage(data);
  },
  searchHistoryUsernames: async (prefix: string, signal: AbortSignal) => {
    if (!prefix || prefix.includes('*')) return [];
    const pattern = `${prefix.replace(/[\\%_]/g, '\\$&')}%`;
    const usernames = new Set<string>();
    const pageSize = 250;
    let after: string | undefined;
    while (!signal.aborted) {
      let query = supabase.from('pixel_war_placements').select('username')
        .eq('canvas_id', 1).ilike('username', pattern);
      if (after !== undefined) query = query.gt('username', after);
      const { data, error } = await query.order('username').limit(pageSize).abortSignal(signal);
      if (error) throw new Error(error.message);
      if (data.length === 0) break;
      for (const row of data) usernames.add(row.username);
      // Skip repeated placements for the last username before fetching the next page.
      after = data[data.length - 1].username;
    }
    return [...usernames];
  },
  pixelHistory: async (x: number, y: number, afterVersion: number, signal: AbortSignal) => {
    const { data, error } = await supabase.from('pixel_war_placements')
      .select(historyColumns)
      .eq('canvas_id', 1).eq('x', x).eq('y', y).gt('version', afterVersion)
      .order('version', { ascending: true }).limit(historyPageSize + 1).abortSignal(signal);
    if (error) throw new Error(error.message);
    return readHistoryPage(data);
  },
  rename: async (title: string) => readCanvas(await rpc('pixel_war_rename', { p_title: title })),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred. Please retry.';
}
