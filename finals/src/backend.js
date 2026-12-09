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
