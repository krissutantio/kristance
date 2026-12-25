import { encryptText } from './crypto';
import { encodeVisitMetadata, type VisitFlightDetails } from './flightDetails';
import { supabase, type Couple, type VisitTodoRow } from './supabase';

export async function saveNextVisit(params: {
  nextVisitIso: string | null;
  title?: string;
  flight?: VisitFlightDetails | null;
  aesKey: CryptoKey;
}): Promise<Couple> {
  if (!supabase) throw new Error('Supabase is not configured.');

  let titleCiphertext: string | null = null;
  let titleIv: string | null = null;
  const encoded = encodeVisitMetadata({
    v: 1,
    title: params.title?.trim() ?? '',
    flight: params.flight ?? undefined,
  });

  if (params.nextVisitIso && encoded) {
    const encrypted = await encryptText(params.aesKey, encoded);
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

export async function pullFlightDetails(params: {
  flightNumber: string;
  date: string;
}): Promise<{ flight: VisitFlightDetails; provider: string }> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.functions.invoke('kristance-scheduler', {
    body: {
      action: 'flight_lookup',
      flightNumber: params.flightNumber,
      date: params.date,
    },
  });

  if (error) {
    const ctx = (error as { context?: unknown }).context;
    if (ctx && typeof ctx === 'object' && 'text' in ctx && typeof (ctx as Response).text === 'function') {
      const res = ctx as Response;
      try {
        const raw = await res.clone().text();
        let parsedMsg = raw.trim();
        try {
          const json = JSON.parse(raw) as { error?: unknown; message?: unknown };
          if (typeof json.error === 'string' && json.error.trim()) {
            parsedMsg = json.error.trim();
          } else if (typeof json.message === 'string' && json.message.trim()) {
            parsedMsg = json.message.trim();
          }
        } catch {
          // Keep raw response body if not JSON
        }
        throw new Error(parsedMsg || error.message);
      } catch (inner) {
        if (inner instanceof Error && inner.message) {
          throw inner;
        }
      }
    }
    throw error;
  }

  const payload = data as {
    ok?: boolean;
    error?: string;
    provider?: string;
    flight?: VisitFlightDetails;
  };
  if (payload?.error || !payload?.flight) {
    throw new Error(payload?.error || 'Could not pull flight details right now.');
  }

  return {
    flight: payload.flight,
    provider: payload.provider ?? 'unknown',
  };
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
