import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import type { Message } from '../state/store';
import { copyText } from '../lib/clipboard';

export function MessageBubble({ message }: { message: Message }) {
  const [copied, setCopied] = useState(false);

  if (message.status === 'error') {
    return (
      <div className="bubble error">
        <strong>Error:</strong> {message.errorMessage ?? 'Unknown error'}
      </div>
    );
  }

  const isUser = message.role === 'user';
  const canCopy = !isUser && message.content.length > 0 && message.status !== 'streaming';

  async function onCopy() {
    await copyText(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className={`bubble ${isUser ? 'user' : 'assistant'}`}>
      {isUser ? (
        <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
      ) : (
        <>
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {message.content || ''}
          </ReactMarkdown>
          {message.status === 'streaming' && <span className="caret" />}
          {canCopy && (
            <button className="copy-btn" onClick={onCopy} title="Copy response">
              {copied ? '✓ copied' : '⧉ copy'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
