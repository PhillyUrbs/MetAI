// Shared types between main, preload, and renderer.

export interface ModelConfig {
  id: string;
  label: string;
  deploymentName: string;
  endpoint?: string;
  maxTokens?: number;
  temperature?: number;
}

export type Role = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface StartChatRequest {
  modelId: string;
  deploymentName: string;
  endpoint?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatChunk {
  contentDelta: string;
}

export interface ChatDone {
  latencyMs: number;
  promptTokens?: number;
  completionTokens?: number;
  finishReason?: string;
}

export interface ChatError {
  message: string;
}

export interface MetAIBridge {
  listModels: () => Promise<ModelConfig[]>;
  hasCredentials: () => Promise<boolean>;
  startChat: (
    req: StartChatRequest,
    onChunk: (c: ChatChunk) => void,
    onDone: (d: ChatDone) => void,
    onError: (e: ChatError) => void
  ) => Promise<string>; // returns requestId; use cancel(requestId) to abort
  cancel: (requestId: string) => Promise<void>;
}

declare global {
  interface Window {
    metai: MetAIBridge;
  }
}
