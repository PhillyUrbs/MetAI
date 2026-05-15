import { contextBridge, ipcRenderer } from 'electron';
import type {
  ChatChunk,
  ChatDone,
  ChatError,
  MetAIBridge,
  ModelConfig,
  StartChatRequest
} from '../src/types';

const bridge: MetAIBridge = {
  listModels: () => ipcRenderer.invoke('foundry:models:list') as Promise<ModelConfig[]>,
  hasCredentials: () => ipcRenderer.invoke('foundry:has-credentials') as Promise<boolean>,
  async startChat(req: StartChatRequest, onChunk, onDone, onError) {
    const requestId = (await ipcRenderer.invoke('foundry:chat:start', req)) as string;
    const chunkCh = `foundry:chat:chunk:${requestId}`;
    const doneCh = `foundry:chat:done:${requestId}`;
    const errCh = `foundry:chat:error:${requestId}`;

    const chunkListener = (_: unknown, c: ChatChunk) => onChunk(c);
    const doneListener = (_: unknown, d: ChatDone) => {
      cleanup();
      onDone(d);
    };
    const errListener = (_: unknown, e: ChatError) => {
      cleanup();
      onError(e);
    };
    function cleanup() {
      ipcRenderer.off(chunkCh, chunkListener);
      ipcRenderer.off(doneCh, doneListener);
      ipcRenderer.off(errCh, errListener);
    }

    ipcRenderer.on(chunkCh, chunkListener);
    ipcRenderer.once(doneCh, doneListener);
    ipcRenderer.once(errCh, errListener);

    return requestId;
  },
  cancel: (requestId: string) => ipcRenderer.invoke('foundry:chat:cancel', requestId)
};

contextBridge.exposeInMainWorld('metai', bridge);
