import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Exécute le vrai `main.mjs` avec un faux Electron, sans fenêtre, et rend le nombre de moteurs lancés. */
function engines({ inApplications, answer = 0 }) {
  const home = mkdtempSync(join(tmpdir(), 'bureau-main-'));
  const script = `
    import { registerHooks } from 'node:module';
    import { EventEmitter } from 'node:events';
    const app = Object.assign(new EventEmitter(), {
      isPackaged: true, setName() {}, setPath() {}, getPath: () => ${JSON.stringify(home)}, getVersion: () => '0.0.0', requestSingleInstanceLock: () => true,
      whenReady: async () => {}, isInApplicationsFolder: () => ${inApplications}, setLoginItemSettings() {}, getLoginItemSettings: () => ({}), exit() {}, relaunch() {},
      quit() { app.emit('before-quit'); },
      // Comme le vrai : l'app rangée se rouvre, celle-ci se ferme, et le code qui suit s'exécute encore.
      moveToApplicationsFolder() { app.quit(); return true; },
    });
    globalThis.faux = { app, engines: 0 };
    const sources = {
      electron: \`const { app } = globalThis.faux; export { app };
        export const dialog = { showMessageBoxSync: () => ${answer} };
        export class BrowserWindow { webContents = { setWindowOpenHandler() {}, on() {}, session: { setPermissionRequestHandler() {} } }; on() {} loadURL() {} }
        export class Tray { setTitle() {} setContextMenu() {} }
        export const Menu = { buildFromTemplate() {} }, nativeImage = { createEmpty() {} }, shell = {}, powerSaveBlocker = {}, powerMonitor = { on() {} }; export class Notification {}\`,
      'electron-updater': 'export default { autoUpdater: { on() {}, checkForUpdates: async () => {} } };',
      'node:child_process': \`export const execFile = () => {}, execFileSync = () => '', spawn = () => { globalThis.faux.engines++; return { once() {}, kill() {}, unref() {} }; };\`,
      ws: 'export class WebSocket { on() {} close() {} }',
    };
    registerHooks({
      resolve: (name, context, next) => (sources[name] ? { url: 'faux:' + name, shortCircuit: true } : next(name, context)),
      load: (url, context, next) => (url.startsWith('faux:') ? { format: 'module', source: sources[url.slice(5)], shortCircuit: true } : next(url, context)),
    });
    globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });
    await import(${JSON.stringify(new URL(process.env.BUREAU_MAIN ?? './main.mjs', import.meta.url).href)});
    setTimeout(() => { console.log(globalThis.faux.engines); process.exit(); }, 800);`;
  try {
    return Number(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }));
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

test('rangée dans Applications, l’ancienne copie ne lance pas un deuxième moteur sur les mêmes données', () => {
  assert.equal(engines({ inApplications: true }), 1);
  assert.equal(engines({ inApplications: false, answer: 0 }), 0);
  assert.equal(engines({ inApplications: false, answer: 1 }), 0);
});
