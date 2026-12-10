import { createClient } from '@supabase/supabase-js';

// The publishable key identifies the project. Row-level policies authorize each request.
const url = import.meta.env.VITE_FINALS_SUPABASE_URL || 'https://mydincmjmdzemywwlhxg.supabase.co';
const key = import.meta.env.VITE_FINALS_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Ufp2dBYLPIrXOQSDAxdv8A_cqsTHckD';
export const supabase = createClient(url, key);

const fields = 'course, bank_version, answers, choice_order, question_order, study, revision';

export async function loadProgress() {
  const { data, error } = await supabase.from('finals_progress').select(fields);
  if (error) throw error;
  return Object.fromEntries(data.map(row => [progressKey(row.course, row.bank_version), row]));
}

export function progressKey(course, version) {
  return `${course}:${version}`;
}

export async function saveProgress(course, previous, attempt) {
  const table = supabase.from('finals_progress');
  const changes = { ...attempt, revision: (previous?.revision ?? 0) + 1 };
  const query = previous
    ? table.update(changes).eq('course', course.slug)
      .eq('bank_version', course.version).eq('revision', previous.revision)
    : table.insert({ course: course.slug, bank_version: course.version, ...changes });
  const { data, error } = await query.select(fields).maybeSingle();
  if (error && error.code !== '23505') throw error;
  return data;
}

export async function recordStatistics(accessToken, batch, metrics, keepalive) {
  const response = await fetch(`${url}/rest/v1/rpc/record_finals_statistics`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ batch, metrics }),
    keepalive,
  });
  if (!response.ok) throw new Error('Could not sync statistics.');
}

export async function loadStatistics() {
  const pageSize = 800;
  const rows = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await supabase.from('finals_statistics')
      .select('course,bank_version,mode,question_id,opens,seen,elapsed_ms,answered,correct,guessed,reviewed,started,completed,best,recalls,resets')
      .order('course').order('bank_version').order('mode').order('question_id').range(start, start + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function loadCommunityStatistics({ course, mode, question, version, metric, offset }, signal) {
  const query = supabase.rpc('get_finals_community_statistics', {
    course_filter: course || null,
    mode_filter: mode || null,
    question_filter: question || null,
    version_filter: version ?? null,
    metric_filter: metric ?? null,
    page_offset: offset ?? 0,
  });
  const { data, error } = await query.abortSignal(signal);
  if (error) throw error;
  return data;
}
