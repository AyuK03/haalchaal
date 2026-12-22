import { readMedicineLog } from '../../modules/haalchaal-ring';
import { pairedElderId } from '../backend/pairing';
import { emptyBook } from '../memory/memories';
import { loadBook } from '../memory/store';
import { notesForModel, openingSteps, type OpeningStep } from '../notes/check';
import { pendingNotes } from '../notes/notes';
import type { AgentConfig } from '../profile/compile';
import { nextQuestion } from '../stories/stories';
import { newConversation, type Conversation } from './conversation';

/** Everything a call needs before Saathi speaks: the phone's memory, today's reminders, the family's notes. */
export async function prepareCall(config: AgentConfig, now: Date): Promise<{ conv: Conversation; opening: OpeningStep[] }> {
  try {
    const [book, elderId] = await Promise.all([loadBook(), pairedElderId()]);
    // Offline, the notes and the family's question simply wait for the next call.
    const [notes, story] = elderId ? await Promise.all([pendingNotes(elderId).catch(() => []), nextQuestion(elderId).catch(() => null)]) : [[], null];
    const conv = newConversation({ config, book, log: readMedicineLog(), notes: notesForModel(notes), now, story });
    return { conv, opening: openingSteps(config.addressAs, now, notes) };
  } catch {
    // The call always starts, with no memories or notes if the phone's store fails.
    return { conv: newConversation({ config, book: emptyBook(), log: [], notes: [], now }), opening: openingSteps(config.addressAs, now, []) };
  }
}
