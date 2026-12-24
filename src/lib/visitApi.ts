import { encryptText } from './crypto';
import { supabase, type Couple, type VisitTodoRow } from './supabase';

export async function saveNextVisit(params: {
  nextVisitIso: string | null;
  title?: string;
  aesKey: CryptoKey;
}): Promise<Couple> {
  if (!supabase) throw new Error('Supabase is not configured.');

  let titleCiphertext: string | null = null;
  let titleIv: string | null = null;
  const trimmed = params.title?.trim() ?? '';

  if (params.nextVisitIso && trimmed) {
    const encrypted = await encryptText(params.aesKey, trimmed);
    titleCiphertext = encrypted.ciphertext;
    titleIv = encrypted.iv;
  }

  const { data, error } = await supabase.rpc('set_next_visit', {
    p_next_visit_at: params.nextVisitIso,
    p_title_ciphertext: titleCiphertext,
    p_title_iv: titleIv,
  });
  if (error) throw error;
  return data as Couple;
}

export async function addVisitTodo(params: {
  coupleId: string;
  userId: string;
  text: string;
  aesKey: CryptoKey;
}): Promise<VisitTodoRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const encrypted = await encryptText(params.aesKey, params.text.trim());

  const { data, error } = await supabase
    .from('visit_todos')
    .insert({
      couple_id: params.coupleId,
      created_by: params.userId,
      text_ciphertext: encrypted.ciphertext,
      text_iv: encrypted.iv,
      is_done: false,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as VisitTodoRow;
}

export async function toggleVisitTodo(params: {
  todoId: string;
  isDone: boolean;
  userId: string;
}): Promise<VisitTodoRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('visit_todos')
    .update({
      is_done: params.isDone,
      completed_by: params.isDone ? params.userId : null,
      completed_at: params.isDone ? new Date().toISOString() : null,
    })
    .eq('id', params.todoId)
    .select('*')
    .single();
  if (error) throw error;
  return data as VisitTodoRow;
}

export async function deleteVisitTodo(todoId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('visit_todos').delete().eq('id', todoId);
  if (error) throw error;
}
