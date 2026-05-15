import React from 'react';
import { ModelColumn } from './ModelColumn';
import { SLOTS, type Conversation } from '../state/store';

export function ConversationView({ conversation }: { conversation: Conversation }) {
  return (
    <div className="conversation">
      {SLOTS.map((slot) => (
        <ModelColumn key={slot} conversation={conversation} slot={slot} />
      ))}
    </div>
  );
}
