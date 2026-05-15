import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { randomUUID } from 'crypto';
import ModelClientImport, { isUnexpected } from '@azure-rest/ai-inference';
// CJS/ESM interop: when bundled as ESM and required at runtime, the default
// export ends up as { default: fn }. Unwrap it.
const ModelClient = ((ModelClientImport as any).default ?? ModelClientImport) as typeof ModelClientImport;
import { AzureKeyCredential, type TokenCredential } from '@azure/core-auth';
import { DefaultAzureCredential } from '@azure/identity';
import { createSseStream } from '@azure/core-sse';
import type { IncomingMessage } from 'http';
import type { StartChatRequest } from '../../src/types';

const clientCache = new Map<string, ReturnType<typeof ModelClient>>();
const inflight = new Map<string, AbortController>();

let sharedTokenCredential: TokenCredential | null = null;
function getTokenCredential(): TokenCredential {
  if (!sharedTokenCredential) sharedTokenCredential = new DefaultAzureCredential();
  return sharedTokenCredential;
}

function getClient(endpoint: string) {
  const cached = clientCache.get(endpoint);
  if (cached) return cached;
  const apiKey = process.env.FOUNDRY_API_KEY;
  const credential = apiKey ? new AzureKeyCredential(apiKey) : getTokenCredential();
  const client = apiKey
    ? ModelClient(endpoint, credential)
    : ModelClient(endpoint, credential, {
        credentials: { scopes: ['https://cognitiveservices.azure.com/.default'] }
      });
  clientCache.set(endpoint, client);
  return client;
}

interface SseDelta {
  choices?: Array<{
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export function registerFoundryIpc(): void {
  ipcMain.handle(
    'foundry:chat:start',
    async (event: IpcMainInvokeEvent, req: StartChatRequest): Promise<string> => {
      const requestId = randomUUID();
      const controller = new AbortController();
      inflight.set(requestId, controller);

      const wc = event.sender;
      const chunkCh = `foundry:chat:chunk:${requestId}`;
      const doneCh = `foundry:chat:done:${requestId}`;
      const errCh = `foundry:chat:error:${requestId}`;

      const endpoint = req.endpoint ?? process.env.FOUNDRY_ENDPOINT;
      if (!endpoint) {
        queueMicrotask(() =>
          wc.send(errCh, { message: 'FOUNDRY_ENDPOINT is not configured (.env).' })
        );
        inflight.delete(requestId);
        return requestId;
      }

      // Run streaming in background; do not block invoke handler.
      void runStream(requestId, endpoint, req, controller, wc, chunkCh, doneCh, errCh).finally(
        () => inflight.delete(requestId)
      );

      return requestId;
    }
  );

  ipcMain.handle('foundry:chat:cancel', (_e, requestId: string) => {
    const ctrl = inflight.get(requestId);
    if (ctrl) ctrl.abort();
    inflight.delete(requestId);
  });
}

async function runStream(
  _requestId: string,
  endpoint: string,
  req: StartChatRequest,
  controller: AbortController,
  wc: WebContents,
  chunkCh: string,
  doneCh: string,
  errCh: string
): Promise<void> {
  const started = Date.now();
  try {
    const client = getClient(endpoint);
    const response = await client.path('/chat/completions').post({
      body: {
        model: req.deploymentName,
        messages: req.messages,
        stream: true,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        ...(req.maxTokens !== undefined ? { max_tokens: req.maxTokens } : {})
      },
      abortSignal: controller.signal
    }).asNodeStream();

    if (isUnexpected(response as any)) {
      const body = (response as any).body;
      let errMsg: string;
      try {
        errMsg =
          typeof body === 'string'
            ? body
            : body && typeof body === 'object'
              ? JSON.stringify(body)
              : `HTTP ${response.status}`;
      } catch {
        errMsg = `HTTP ${response.status}`;
      }
      wc.send(errCh, { message: `HTTP ${response.status}: ${errMsg}` });
      return;
    }

    const stream = response.body as IncomingMessage | undefined;
    if (!stream) {
      wc.send(errCh, { message: 'Empty response stream.' });
      return;
    }

    const sse = createSseStream(stream);
    let promptTokens: number | undefined;
    let completionTokens: number | undefined;
    let finishReason: string | undefined;

    for await (const event of sse) {
      if (controller.signal.aborted) break;
      if (!event.data || event.data === '[DONE]') continue;
      let parsed: SseDelta;
      try {
        parsed = JSON.parse(event.data) as SseDelta;
      } catch {
        continue;
      }
      const choice = parsed.choices?.[0];
      const delta = choice?.delta?.content;
      if (delta) wc.send(chunkCh, { contentDelta: delta });
      if (choice?.finish_reason) finishReason = choice.finish_reason;
      if (parsed.usage) {
        promptTokens = parsed.usage.prompt_tokens ?? promptTokens;
        completionTokens = parsed.usage.completion_tokens ?? completionTokens;
      }
    }

    if (controller.signal.aborted) {
      wc.send(doneCh, { latencyMs: Date.now() - started, finishReason: 'aborted' });
      return;
    }

    wc.send(doneCh, {
      latencyMs: Date.now() - started,
      promptTokens,
      completionTokens,
      finishReason
    });
  } catch (err) {
    if (controller.signal.aborted) {
      wc.send(doneCh, { latencyMs: Date.now() - started, finishReason: 'aborted' });
      return;
    }
    const message = err instanceof Error ? err.message : String(err);
    wc.send(errCh, { message });
  }
}
