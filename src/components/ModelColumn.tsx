import React, { useEffect, useRef } from 'react';
import { useStore, type Slot, type Conversation } from '../state/store';
import { MessageBubble } from './MessageBubble';
import { formatLatency, formatTokens } from '../lib/format';

export function ModelColumn({ conversation, slot }: { conversation: Conversation; slot: Slot }) {
  const models = useStore((s) => s.models);
  const setSlotModel = useStore((s) => s.setSlotModel);
  const retrySlot = useStore((s) => s.retrySlot);
  const thread = conversation.threads[slot];
  const messagesRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);

  // Smart auto-scroll: stay pinned if user is near bottom.
  useEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    if (pinnedRef.current) el.scrollTop = el.scrollHeight;
  }, [thread]);

  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    pinnedRef.current = distance < 50;
  }

  const last = thread[thread.length - 1];
  const lastAssistant = [...thread].reverse().find((m) => m.role === 'assistant');
  const streaming = last?.status === 'streaming';
  const errored = lastAssistant?.status === 'error';

  return (
    <div className="column">
      <div className="column-header">
        <select
          value={conversation.modelSlots[slot]}
          onChange={(e) => setSlotModel(conversation.id, slot, e.target.value)}
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <span className={`column-status ${streaming ? 'streaming' : errored ? 'error' : ''}`}>
          {streaming ? '● streaming' : errored ? '● error' : ''}
        </span>
      </div>
      <div className="messages" ref={messagesRef} onScroll={onScroll}>
        {thread.map((m) => (
          <div key={m.id}>
            <MessageBubble message={m} />
            {m.role === 'assistant' && m.status === 'error' && (
              <button
                className="retry-btn"
                onClick={() => retrySlot(conversation.id, slot, m.id)}
              >
                Retry
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="column-footer">
        {lastAssistant?.status === 'done' && (
          <>
            {formatLatency(lastAssistant.latencyMs ?? 0)}
            {(lastAssistant.promptTokens || lastAssistant.completionTokens) &&
              ` · ${formatTokens(lastAssistant.promptTokens, lastAssistant.completionTokens)}`}
          </>
        )}
      </div>
    </div>
  );
}
