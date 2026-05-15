import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'path';
import { config as loadEnv } from 'dotenv';
import { readFileSync, existsSync } from 'fs';
import type { ModelConfig } from '../src/types';
import { registerFoundryIpc } from './ipc/foundry';

loadEnv();
// Also try .env next to the executable (portable build)
if (app.isPackaged) {
  loadEnv({ path: join(process.resourcesPath, '..', '.env') });
  loadEnv({ path: join(app.getPath('exe'), '..', '.env') });
}

function loadModelsConfig(): ModelConfig[] {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, 'models.config.json')]
    : [join(__dirname, '../../models.config.json'), join(process.cwd(), 'models.config.json')];

  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const raw = JSON.parse(readFileSync(p, 'utf8')) as { models: ModelConfig[] };
        return raw.models ?? [];
      } catch (err) {
        console.error('Failed to parse models.config.json at', p, err);
      }
    }
  }
  return [];
}

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: '#0f1115',
    title: 'MetAI',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  const models = loadModelsConfig();
  ipcMain.handle('foundry:models:list', () => models);
  ipcMain.handle('foundry:has-credentials', () => {
    // Endpoint is required; auth comes from FOUNDRY_API_KEY (if set) or
    // DefaultAzureCredential (az login / AZURE_* env vars / managed identity).
    return Boolean(process.env.FOUNDRY_ENDPOINT);
  });
  registerFoundryIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
