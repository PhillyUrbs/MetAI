import type { Conversation, Slot } from '../state/store';
import { SLOTS } from '../state/store';
import type { ModelConfig } from '../types';

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

export function conversationToMarkdown(
  conv: Conversation,
  models: ModelConfig[]
): string {
  const labelFor = (id: string) => models.find((m) => m.id === id)?.label ?? id;
  const lines: string[] = [];
  lines.push(`# ${conv.title}`, '');
  if (conv.systemPrompt.trim()) {
    lines.push('## System prompt', '', conv.systemPrompt.trim(), '');
  }
  lines.push(
    `**Models:** ` +
      SLOTS.map((s) => `Slot ${s + 1}: ${labelFor(conv.modelSlots[s])}`).join(' · '),
    `**Temperature:** ${conv.temperature.toFixed(1)}`,
    ''
  );

  // Walk turns by index (slot 0 user messages drive the turn order — they're broadcast).
  const turns = conv.threads[0].length;
  for (let i = 0; i < turns; i++) {
    const userMsg = conv.threads[0][i];
    if (userMsg?.role === 'user') {
      lines.push(`---`, '', `## User`, '', userMsg.content.trim(), '');
      // Find the next assistant in each slot after this user message.
      for (const slot of SLOTS) {
        const thread = conv.threads[slot];
        // Find the user message in this slot's thread by id, then take the next message.
        const idx = thread.findIndex((m) => m.id === userMsg.id);
        const next = idx >= 0 ? thread[idx + 1] : undefined;
        const label = labelFor(conv.modelSlots[slot]);
        lines.push(`### ${label}`, '');
        if (!next || next.role !== 'assistant') {
          lines.push('_(no response)_', '');
        } else if (next.status === 'error') {
          lines.push(`> Error: ${next.errorMessage ?? 'unknown'}`, '');
        } else {
          lines.push(next.content.trim() || '_(empty)_', '');
        }
      }
    }
  }
  return lines.join('\n');
}
