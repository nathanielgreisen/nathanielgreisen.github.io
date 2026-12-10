import { supabase } from './backend';

const summaryFields = 'id,title,updated_at';
const editorFields = `${summaryFields},body,revision`;

export const maxNoteTitle = 120;
export const maxNoteBody = 32000;

export async function loadNoteSummaries() {
  const pageSize = 250;
  const table = supabase.from('finals_notes');
  const notes = [];
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await table.select(summaryFields).order('updated_at', { ascending: false })
      .order('id').range(start, start + pageSize - 1);
    if (error) throw error;
    notes.push(...data);
    if (data.length < pageSize) return notes;
  }
}

export async function loadNote(id) {
  const { data, error } = await supabase.from('finals_notes').select(editorFields).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveNote({ id, title, body, revision }) {
  const table = supabase.from('finals_notes');
  const values = { title, body };
  const query = revision === null
    ? table.insert({ id, ...values })
    : table.update(values).eq('id', id).eq('revision', revision);
  const { data, error } = await query.select(editorFields).maybeSingle();
  if (error && error.code !== '23505') throw error;
  if (data) return data;

  // An earlier request may have been stored even if its response was lost.
  const current = await loadNote(id);
  return current?.title === title && current.body === body ? current : null;
}
