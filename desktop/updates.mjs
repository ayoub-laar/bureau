import { app } from 'electron';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import updater from 'electron-updater';

const { autoUpdater } = updater;
const bundle = () => resolve(dirname(app.getPath('exe')), '../..');

/**
 * Mises à jour : téléchargées en silence, installées quand rien n'est en cours. La version en
 * place est gardée de côté juste avant, pour pouvoir revenir en arrière en un clic.
 */
export function startUpdates({ home, base, quit }) {
  const versions = home + 'versions/';
  const banned = home + 'version-ecartee.json';
  const previous = () => {
    const name = existsSync(versions) ? readdirSync(versions).find((n) => /^Bureau-[\w.-]+\.app$/.test(n)) : undefined;
    const version = name?.slice(7, -4);
    return version && version !== app.getVersion() ? version : null;
  };
  const skipped = () => {
    try {
      return JSON.parse(readFileSync(banned, 'utf8')).version;
    } catch {
      return null;
    }
  };
  const tell = (body) =>
    fetch(base() + '/api/maj', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined);

  /** Copie instantanée de l'app en place (clone APFS) : une seule version est gardée. */
  function keepCurrent() {
    rmSync(versions, { recursive: true, force: true });
    mkdirSync(versions, { recursive: true, mode: 0o700 });
    execFileSync('/bin/cp', ['-Rc', bundle(), versions + 'Bureau-' + app.getVersion() + '.app'], { timeout: 120000 });
  }
  /** Remet la version gardée. La version quittée ne sera pas réinstallée : on attend la suivante. */
  function rollback() {
    const version = previous();
    if (!version) return;
    writeFileSync(banned, JSON.stringify({ version: app.getVersion() }), { mode: 0o600 });
    const script = `while kill -0 "$1" 2>/dev/null; do sleep 0.2; done
rm -rf "$4" "$2.retour"
# La copie est prête avant l'échange : à aucun moment l'app ne manque plus d'un instant.
cp -Rc "$3" "$2.retour" && mv "$2" "$4" && mv "$2.retour" "$2" && rm -rf "$4"
[ -d "$2" ] || mv "$4" "$2"
open "$2"`;
    spawn('/bin/sh', ['-c', script, 'bureau', String(process.pid), bundle(), versions + 'Bureau-' + version + '.app', home + 'version-quittee.app'], { detached: true, stdio: 'ignore' }).unref();
    quit();
    app.quit();
  }

  let ready = null;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;
  autoUpdater.on('update-available', (info) => {
    if (info.version !== skipped()) void autoUpdater.downloadUpdate().catch(() => undefined);
  });
  autoUpdater.on('update-downloaded', (info) => {
    ready = info.version;
  });
  autoUpdater.on('error', () => undefined);
  const check = () => void autoUpdater.checkForUpdates().catch(() => undefined);
  check();
  setInterval(check, 60 * 60000);

  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await tell({ prete: ready, precedente: previous() });
      const r = await (await fetch(base() + '/api/repos', { signal: AbortSignal.timeout(3000) })).json();
      if (r.demande === 'revenir') return rollback();
      if (!ready || (!r.repos && r.demande !== 'installer')) return;
      keepCurrent();
      quit();
      autoUpdater.quitAndInstall();
      // Si l'installation n'aboutit pas, l'app en place repart au lieu de rester sans moteur.
      setTimeout(() => {
        app.relaunch();
        app.exit(1);
      }, 60000);
    } catch {
      /* moteur occupé ou copie impossible : on réessaie au prochain passage */
    } finally {
      busy = false;
    }
  }, 5000).unref?.();
  return { previous, rollback };
}
