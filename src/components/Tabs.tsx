import React, { useState } from 'react';
import { useStore } from '../state/store';
import { conversationToMarkdown, copyText } from '../lib/clipboard';

export function Tabs({ onOpenSettings }: { onOpenSettings: () => void }) {
  const conversations = useStore((s) => s.conversations);
  const activeId = useStore((s) => s.activeId);
  const models = useStore((s) => s.models);
  const hasCredentials = useStore((s) => s.hasCredentials);
  const addTab = useStore((s) => s.addTab);
  const closeTab = useStore((s) => s.closeTab);
  const setActive = useStore((s) => s.setActive);
  const renameTab = useStore((s) => s.renameTab);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);

  const active = conversations.find((c) => c.id === activeId);

  async function copyAll() {
    if (!active) return;
    await copyText(conversationToMarkdown(active, models));
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1500);
  }

  return (
    <div className="tabs">
      {conversations.map((c) => {
        const isActive = c.id === activeId;
        const isEditing = editingId === c.id;
        return (
          <div
            key={c.id}
            className={`tab ${isActive ? 'active' : ''}`}
            onClick={() => !isEditing && setActive(c.id)}
            onDoubleClick={() => {
              setEditingId(c.id);
              setDraft(c.title);
            }}
          >
            {isEditing ? (
              <input
                className="title-input"
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                  renameTab(c.id, draft);
                  setEditingId(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    renameTab(c.id, draft);
                    setEditingId(null);
                  } else if (e.key === 'Escape') {
                    setEditingId(null);
                  }
                }}
              />
            ) : (
              <span className="title">{c.title}</span>
            )}
            <button
              className="close"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(c.id);
              }}
              title="Close tab"
            >
              ×
            </button>
          </div>
        );
      })}
      <button className="tab-add" onClick={addTab} title="New tab">
        +
      </button>
      <div className="tabs-spacer" />
      {!hasCredentials && (
        <span className="creds-warning">FOUNDRY_API_KEY / FOUNDRY_ENDPOINT missing in .env</span>
      )}
      <button className="cog" onClick={copyAll} disabled={!active} title="Copy entire conversation as Markdown">
        {copiedAll ? '✓ copied' : '⧉ Copy all'}
      </button>
      <button className="cog" onClick={onOpenSettings} title="Settings">
        ⚙
      </button>
    </div>
  );
}
