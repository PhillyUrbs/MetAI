import { create } from 'zustand';
import { v4 as uuid } from 'uuid';
import type { ModelConfig } from '../types';
import { buildMessages } from '../lib/buildMessages';
import { loadPersisted, schedulePersist } from '../lib/persist';
import { deriveTitle } from '../lib/format';

export type Slot = 0 | 1 | 2;
export const SLOTS: readonly Slot[] = [0, 1, 2] as const;

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  status: 'streaming' | 'done' | 'error';
  modelId?: string;
  errorMessage?: string;
  latencyMs?: number;
  promptTokens?: number;
  completionTokens?: number;
}

export interface Conversation {
  id: string;
  title: string;
  titleManual: boolean;
  createdAt: number;
  systemPrompt: string;
  temperature: number;
  modelSlots: [string, string, string]; // model ids
  threads: Record<Slot, Message[]>;
}

export interface State {
  models: ModelConfig[];
  hasCredentials: boolean;
  conversations: Conversation[];
  activeId: string | null;

  init: () => Promise<void>;
  addTab: () => void;
  closeTab: (id: string) => void;
  renameTab: (id: string, title: string) => void;
  setActive: (id: string) => void;
  setSlotModel: (convId: string, slot: Slot, modelId: string) => void;
  setSystemPrompt: (convId: string, prompt: string) => void;
  setTemperature: (convId: string, t: number) => void;
  sendPrompt: (text: string) => Promise<void>;
  cancelAll: () => void;
  retrySlot: (convId: string, slot: Slot, assistantMessageId: string) => Promise<void>;
}

// Per-slot AbortController-equivalent: track requestIds outside the store.
const inflight = new Map<string, string>(); // key = `${convId}:${slot}` -> requestId

function defaultModelSlots(models: ModelConfig[]): [string, string, string] {
  const get = (i: number) => models[i]?.id ?? models[0]?.id ?? '';
  return [get(0), get(1), get(2)];
}

function newConversation(models: ModelConfig[]): Conversation {
  return {
    id: uuid(),
    title: 'New Chat',
    titleManual: false,
    createdAt: Date.now(),
    systemPrompt: '',
    temperature: 0.7,
    modelSlots: defaultModelSlots(models),
    threads: { 0: [], 1: [], 2: [] }
  };
}

export const useStore = create<State>((set, get) => ({
  models: [],
  hasCredentials: false,
  conversations: [],
  activeId: null,

  async init() {
    const [models, hasCredentials] = await Promise.all([
      window.metai.listModels(),
      window.metai.hasCredentials()
    ]);
    const persisted = loadPersisted();
    let conversations = persisted?.conversations ?? [];
    let activeId = persisted?.activeId ?? null;

    // Migrate: if a slot's saved model id no longer exists in models.config.json,
    // remap it to the first available model so the column doesn't error out silently.
    const validIds = new Set(models.map((m) => m.id));
    const fallback = models[0]?.id ?? '';
    conversations = conversations.map((c) => {
      const slots = c.modelSlots.map((id) => (validIds.has(id) ? id : fallback)) as [
        string,
        string,
        string
      ];
      return { ...c, modelSlots: slots };
    });

    if (conversations.length === 0) {
      const conv = newConversation(models);
      conversations = [conv];
      activeId = conv.id;
    } else if (!activeId || !conversations.find((c) => c.id === activeId)) {
      activeId = conversations[0].id;
    }
    set({ models, hasCredentials, conversations, activeId });
  },

  addTab() {
    const conv = newConversation(get().models);
    set((s) => ({ conversations: [...s.conversations, conv], activeId: conv.id }));
    schedulePersist(get());
  },

  closeTab(id) {
    set((s) => {
      const idx = s.conversations.findIndex((c) => c.id === id);
      if (idx < 0) return s;
      const next = s.conversations.filter((c) => c.id !== id);
      let activeId = s.activeId;
      if (activeId === id) {
        activeId = next[idx]?.id ?? next[idx - 1]?.id ?? null;
      }
      if (next.length === 0) {
        const conv = newConversation(s.models);
        return { conversations: [conv], activeId: conv.id };
      }
      return { conversations: next, activeId };
    });
    schedulePersist(get());
  },

  renameTab(id, title) {
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, title: title || 'New Chat', titleManual: true } : c
      )
    }));
    schedulePersist(get());
  },

  setActive(id) {
    set({ activeId: id });
    schedulePersist(get());
  },

  setSlotModel(convId, slot, modelId) {
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== convId) return c;
        const slots = [...c.modelSlots] as [string, string, string];
        slots[slot] = modelId;
        return { ...c, modelSlots: slots };
      })
    }));
    schedulePersist(get());
  },

  setSystemPrompt(convId, prompt) {
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === convId ? { ...c, systemPrompt: prompt } : c
      )
    }));
    schedulePersist(get());
  },

  setTemperature(convId, t) {
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === convId ? { ...c, temperature: t } : c
      )
    }));
    schedulePersist(get());
  },

  async sendPrompt(text) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const { activeId, conversations, models } = get();
    if (!activeId) return;
    const conv = conversations.find((c) => c.id === activeId);
    if (!conv) return;

    // Append a single shared user message id to all 3 threads.
    const userMsgId = uuid();
    const now = Date.now();
    const userMsg: Message = {
      id: userMsgId,
      role: 'user',
      content: trimmed,
      createdAt: now,
      status: 'done'
    };

    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== activeId) return c;
        const newTitle = !c.titleManual && c.threads[0].length === 0 ? deriveTitle(trimmed) : c.title;
        return {
          ...c,
          title: newTitle,
          threads: {
            0: [...c.threads[0], userMsg],
            1: [...c.threads[1], { ...userMsg }],
            2: [...c.threads[2], { ...userMsg }]
          }
        };
      })
    }));

    for (const slot of SLOTS) {
      void launchSlot(get, set, activeId, slot, models);
    }
    schedulePersist(get());
  },

  cancelAll() {
    for (const [, requestId] of inflight) {
      void window.metai.cancel(requestId);
    }
    inflight.clear();
  },

  async retrySlot(convId, slot, assistantMessageId) {
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== convId) return c;
        return {
          ...c,
          threads: {
            ...c.threads,
            [slot]: c.threads[slot].filter((m) => m.id !== assistantMessageId)
          }
        };
      })
    }));
    await launchSlot(get, set, convId, slot, get().models);
  }
}));

async function launchSlot(
  get: () => State,
  set: (fn: (s: State) => Partial<State>) => void,
  convId: string,
  slot: Slot,
  models: ModelConfig[]
): Promise<void> {
  const conv = get().conversations.find((c) => c.id === convId);
  if (!conv) return;
  const modelId = conv.modelSlots[slot];
  const model = models.find((m) => m.id === modelId);
  if (!model) {
    appendErrorAssistant(set, convId, slot, modelId, `Model "${modelId}" not found in models.config.json.`);
    return;
  }

  const assistantId = uuid();
  const placeholder: Message = {
    id: assistantId,
    role: 'assistant',
    content: '',
    createdAt: Date.now(),
    status: 'streaming',
    modelId
  };
  set((s) => ({
    conversations: s.conversations.map((c) =>
      c.id === convId
        ? { ...c, threads: { ...c.threads, [slot]: [...c.threads[slot], placeholder] } }
        : c
    )
  }));

  const messages = buildMessages(conv.systemPrompt, get().conversations.find((c) => c.id === convId)!.threads[slot].slice(0, -1));

  const inflightKey = `${convId}:${slot}`;
  try {
    const requestId = await window.metai.startChat(
      {
        modelId,
        deploymentName: model.deploymentName,
        endpoint: model.endpoint,
        messages,
        temperature: conv.temperature,
        maxTokens: model.maxTokens
      },
      (chunk) => {
        set((s) => ({
          conversations: s.conversations.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              threads: {
                ...c.threads,
                [slot]: c.threads[slot].map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + chunk.contentDelta } : m
                )
              }
            };
          })
        }));
      },
      (done) => {
        inflight.delete(inflightKey);
        set((s) => ({
          conversations: s.conversations.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              threads: {
                ...c.threads,
                [slot]: c.threads[slot].map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        status: 'done',
                        latencyMs: done.latencyMs,
                        promptTokens: done.promptTokens,
                        completionTokens: done.completionTokens
                      }
                    : m
                )
              }
            };
          })
        }));
        schedulePersist(get());
      },
      (err) => {
        inflight.delete(inflightKey);
        set((s) => ({
          conversations: s.conversations.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              threads: {
                ...c.threads,
                [slot]: c.threads[slot].map((m) =>
                  m.id === assistantId ? { ...m, status: 'error', errorMessage: err.message } : m
                )
              }
            };
          })
        }));
        schedulePersist(get());
      }
    );
    inflight.set(inflightKey, requestId);
  } catch (err) {
    inflight.delete(inflightKey);
    const message = err instanceof Error ? err.message : String(err);
    set((s) => ({
      conversations: s.conversations.map((c) => {
        if (c.id !== convId) return c;
        return {
          ...c,
          threads: {
            ...c.threads,
            [slot]: c.threads[slot].map((m) =>
              m.id === assistantId ? { ...m, status: 'error', errorMessage: message } : m
            )
          }
        };
      })
    }));
  }
}

function appendErrorAssistant(
  set: (fn: (s: State) => Partial<State>) => void,
  convId: string,
  slot: Slot,
  modelId: string,
  message: string
) {
  const m: Message = {
    id: uuid(),
    role: 'assistant',
    content: '',
    createdAt: Date.now(),
    status: 'error',
    modelId,
    errorMessage: message
  };
  set((s) => ({
    conversations: s.conversations.map((c) =>
      c.id === convId
        ? { ...c, threads: { ...c.threads, [slot]: [...c.threads[slot], m] } }
        : c
    )
  }));
}
