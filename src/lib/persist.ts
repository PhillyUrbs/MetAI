import type { State } from '../state/store';

const KEY = 'metai.conversations.v1';

export function loadPersisted(): Partial<State> | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { conversations: State['conversations']; activeId: string | null };
    if (!parsed.conversations) return null;
    // Reset any in-flight statuses left over from a prior crash/reload.
    for (const c of parsed.conversations) {
      for (const slot of [0, 1, 2] as const) {
        for (const m of c.threads[slot] ?? []) {
          if (m.status === 'streaming') m.status = 'error', (m as any).errorMessage = 'Interrupted';
        }
      }
    }
    return { conversations: parsed.conversations, activeId: parsed.activeId };
  } catch {
    return null;
  }
}

let saveTimer: number | null = null;
export function schedulePersist(state: State): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ conversations: state.conversations, activeId: state.activeId })
      );
    } catch (err) {
      console.error('Persist failed', err);
    }
  }, 250);
}
