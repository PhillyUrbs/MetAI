import React, { useEffect, useState } from 'react';
import { useStore } from './state/store';
import { schedulePersist } from './lib/persist';
import { Tabs } from './components/Tabs';
import { ConversationView } from './components/ConversationView';
import { PromptBar } from './components/PromptBar';
import { SettingsModal } from './components/SettingsModal';

export function App() {
  const init = useStore((s) => s.init);
  const conversations = useStore((s) => s.conversations);
  const activeId = useStore((s) => s.activeId);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    void init();
  }, [init]);

  // Persist on every state change after init.
  useEffect(() => {
    const unsub = useStore.subscribe((s) => schedulePersist(s));
    return unsub;
  }, []);

  const active = conversations.find((c) => c.id === activeId);

  return (
    <div className="app">
      <Tabs onOpenSettings={() => setSettingsOpen(true)} />
      {active ? (
        <>
          <ConversationView conversation={active} />
          <PromptBar conversation={active} />
        </>
      ) : (
        <div style={{ padding: 20 }}>Loading…</div>
      )}
      {settingsOpen && active && (
        <SettingsModal conversation={active} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
