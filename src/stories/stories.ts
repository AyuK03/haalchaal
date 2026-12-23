import { supabase } from '../backend/client';
import { MAX_TRIES, questionProblem } from './check';

export { storyStatus } from './check';

// Stories in the database (migration 20261223090000). The family asks and reads;
// the parent's phone reads the next question and sends what it heard through its
// offline queue (src/sync/device.ts), into story_answers.

export type StoryRow = {
  id: string;
  question: string;
  from_name: string | null;
  answer: string | null;
  tries: number;
  created_at: string;
  asked_at: string | null;
  answered_at: string | null;
};

const COLUMNS = 'id, question, from_name, answer, tries, created_at, asked_at, answered_at';

/** The family's view: every question, newest first. */
export async function listStories(elderId: string): Promise<StoryRow[]> {
  const { data, error } = await supabase.from('stories').select(COLUMNS).eq('elder_id', elderId).order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as StoryRow[];
}

export async function askQuestion(elderId: string, fromName: string, question: string): Promise<void> {
  const problem = questionProblem(question);
  if (problem) throw new Error(problem);
  const uid = (await supabase.auth.getSession()).data.session?.user.id;
  if (!uid) throw new Error('Sign in again to send a question.');
  const { error } = await supabase
    .from('stories')
    .insert({ elder_id: elderId, author_id: uid, question: question.trim(), from_name: fromName.trim().slice(0, 40) || null });
  if (error) throw error;
}

export async function removeStory(id: string): Promise<void> {
  const { error } = await supabase.from('stories').delete().eq('id', id);
  if (error) throw error;
}

/**
 * The parent's phone: the oldest question not answered yet and not asked too often.
 * The phone checks each question again itself (the family app's check can be skipped by
 * anything that writes to the table directly); one that fails is passed over, never asked.
 */
export async function nextQuestion(elderId: string): Promise<{ id: string; question: string; from: string | null } | null> {
  const { data, error } = await supabase
    .from('stories')
    .select('id, question, from_name')
    .eq('elder_id', elderId)
    .is('answered_at', null)
    .lt('tries', MAX_TRIES)
    .order('created_at')
    .limit(5);
  if (error || !data) return null;
  const ok = (data as { id: string; question: string; from_name: string | null }[]).find((q) => !questionProblem(q.question));
  return ok ? { id: ok.id, question: ok.question, from: ok.from_name ?? null } : null;
}
