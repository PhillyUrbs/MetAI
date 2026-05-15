# MetAI

Personal Electron desktop app that sends one prompt to **3 Microsoft Foundry-hosted LLMs in parallel**, streams all 3 responses live into a 3-column UI, and manages multiple conversations as tabs.

> Built for fun — Windows-only, dark theme, no cloud sync, no accounts.

## Prerequisites

- Node.js 20+
- pnpm (`npm i -g pnpm`)
- A Microsoft Foundry project with chat-completion model deployments
- Either:
  - **Entra ID auth (recommended):** Azure CLI installed and `az login` completed; your account needs the **Cognitive Services User** (or **Azure AI Developer**) role on the Foundry project. Or set `AZURE_TENANT_ID` / `AZURE_CLIENT_ID` / `AZURE_CLIENT_SECRET` for a service principal.
  - **API key auth:** the Foundry project's API key (only if key auth is enabled on your project).

## Setup

```powershell
pnpm install
copy .env.example .env
```

Edit `.env` and fill in `FOUNDRY_ENDPOINT`. For auth, either:

- **Entra ID (default):** run `az login` once and leave `FOUNDRY_API_KEY` blank. The app uses `DefaultAzureCredential`, which also picks up `AZURE_*` service-principal env vars and managed identity automatically.
- **API key:** set `FOUNDRY_API_KEY` in `.env`. If both are set, the API key wins.

```
FOUNDRY_ENDPOINT=https://<your-project>.services.ai.azure.com/models
```

Edit `models.config.json` and set each `deploymentName` to the actual deployment name in your Foundry project. Optionally add `endpoint` per model to override the global one. Optional fields: `maxTokens`, `temperature`.

## Run

```powershell
pnpm dev
```

## Build (Windows installer + portable)

```powershell
pnpm dist:win
```

Outputs to `dist/`. For the portable build, place a `.env` file next to the `.exe`.

## Notes

- The API key (if used) lives only in the main process — the renderer reaches Foundry exclusively via IPC. With Entra ID auth, no secret is in `.env` at all when using `az login`.
- History is stored in the renderer's `localStorage` under `metai.conversations.v1`. Clear it from DevTools → Application to reset.
- Last 20 messages per slot are sent to the model. The shared user message is broadcast to all 3 threads but each slot keeps its own assistant history.
- One column failing does not fail the turn; click **Retry** under the errored bubble to re-run just that slot.
