import type { ChatMessage } from '../types';
import type { Message } from '../state/store';

const MAX_TURNS = 20;

export function buildMessages(
  systemPrompt: string,
  thread: Message[]
): ChatMessage[] {
  const out: ChatMessage[] = [];
  if (systemPrompt.trim()) out.push({ role: 'system', content: systemPrompt });
  // Only include completed messages or the streaming one's content so far.
  const usable = thread.filter((m) => m.status !== 'error');
  const trimmed = usable.slice(-MAX_TURNS);
  for (const m of trimmed) {
    if (!m.content) continue;
    out.push({ role: m.role, content: m.content });
  }
  return out;
}
