import React, { useState } from 'react';
import { useStore, SLOTS, type Conversation } from '../state/store';

export function PromptBar({ conversation }: { conversation: Conversation }) {
  const sendPrompt = useStore((s) => s.sendPrompt);
  const cancelAll = useStore((s) => s.cancelAll);
  const setTemperature = useStore((s) => s.setTemperature);
  const [text, setText] = useState('');

  const isStreaming = SLOTS.some((slot) => {
    const t = conversation.threads[slot];
    return t[t.length - 1]?.status === 'streaming';
  });

  function send() {
    if (!text.trim() || isStreaming) return;
    void sendPrompt(text);
    setText('');
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="promptbar">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Ask all 3 models… (Enter to send, Shift+Enter for newline)"
        rows={2}
      />
      <div className="promptbar-controls">
        <div className="temp-control">
          <label htmlFor="temp">temp</label>
          <input
            id="temp"
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={conversation.temperature}
            onChange={(e) => setTemperature(conversation.id, parseFloat(e.target.value))}
          />
          <span>{conversation.temperature.toFixed(1)}</span>
        </div>
        {isStreaming ? (
          <button className="stop-btn" onClick={cancelAll}>
            Stop
          </button>
        ) : (
          <button className="send-btn" onClick={send} disabled={!text.trim()}>
            Send
          </button>
        )}
      </div>
    </div>
  );
}
