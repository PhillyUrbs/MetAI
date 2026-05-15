import React, { useState } from 'react';
import { useStore, SLOTS, type Conversation } from '../state/store';

export function SettingsModal({
  conversation,
  onClose
}: {
  conversation: Conversation;
  onClose: () => void;
}) {
  const models = useStore((s) => s.models);
  const setSlotModel = useStore((s) => s.setSlotModel);
  const setSystemPrompt = useStore((s) => s.setSystemPrompt);
  const [systemDraft, setSystemDraft] = useState(conversation.systemPrompt);

  function save() {
    setSystemPrompt(conversation.id, systemDraft);
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Settings — {conversation.title}</h2>

        {SLOTS.map((slot) => (
          <React.Fragment key={slot}>
            <label htmlFor={`slot-${slot}`}>Slot {slot + 1} model</label>
            <select
              id={`slot-${slot}`}
              value={conversation.modelSlots[slot]}
              onChange={(e) => setSlotModel(conversation.id, slot, e.target.value)}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </React.Fragment>
        ))}

        <label htmlFor="sys">System prompt (applied to all 3 models)</label>
        <textarea
          id="sys"
          value={systemDraft}
          onChange={(e) => setSystemDraft(e.target.value)}
          placeholder="e.g. You are a concise assistant. Always show code in fenced blocks."
        />

        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={save}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
