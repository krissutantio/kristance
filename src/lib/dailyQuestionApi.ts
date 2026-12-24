import { encryptText } from './crypto';
import { notifyPartnerActivity } from './pushApi';
import { supabase, type DailyQuestionAnswerRow } from './supabase';

export async function fetchDailyQuestionAnswers(
  coupleId: string,
): Promise<DailyQuestionAnswerRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('daily_question_answers')
    .select('*')
    .eq('couple_id', coupleId)
    .order('question_date', { ascending: false })
    .limit(120);
  if (error) throw error;
  return (data ?? []) as DailyQuestionAnswerRow[];
}

export async function saveDailyQuestionAnswer(params: {
  coupleId: string;
  userId: string;
  questionDate: string;
  answerText: string;
  aesKey: CryptoKey;
}): Promise<DailyQuestionAnswerRow> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const trimmed = params.answerText.trim().slice(0, 400);
  if (!trimmed) throw new Error('Write an answer before saving.');

  const encrypted = await encryptText(params.aesKey, trimmed);
  const { data, error } = await supabase
    .from('daily_question_answers')
    .upsert(
      {
        couple_id: params.coupleId,
        question_date: params.questionDate,
        user_id: params.userId,
        answer_ciphertext: encrypted.ciphertext,
        answer_iv: encrypted.iv,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'couple_id,question_date,user_id' },
    )
    .select('*')
    .single();

  if (error) throw error;
  void notifyPartnerActivity('daily_question');
  return data as DailyQuestionAnswerRow;
}
