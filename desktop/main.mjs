import { app, BrowserWindow, dialog, Menu, nativeImage, Notification, powerMonitor, powerSaveBlocker, shell, Tray } from 'electron';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { notices } from './alerts.mjs';
import { keepAwake } from './awake.mjs';
import { startUpdates } from './updates.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
app.setName('Bureau');
/** App d'essai (`node scripts/app.ts --essai <dossier>`) : données à part, réponses écrites d'avance, sans modèle. */
const { essai: trial, versions } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
if (trial) app.setPath('userData', trial);
/** L'app installée range tout dans « Application Support » : une mise à jour la remplace sans toucher aux données. */
const installed = app.isPackaged;
const home = installed ? app.getPath('userData') + '/' : root;
const data = home + 'data/';
let base = new URL(process.env.BUREAU_URL ?? 'http://127.0.0.1:8787');
const measuring = process.argv.includes('--mesure');
if (base.hostname !== '127.0.0.1' && !(base.protocol === 'https:' && base.hostname.endsWith('.ts.net')))
  throw new Error('Adresse privée requise.');
const local = base.hostname === '127.0.0.1';
if (base.username || base.password) throw new Error('Adresse sans identifiants requise.');
const password =
  process.env.BUREAU_TAILSCALE || process.env.BUREAU_AUTH === '1' || base.protocol === 'https:'
    ? execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'Bureau accès privé', '-a', 'ayoub', '-w'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    : null;
const headers = password ? { Authorization: 'Basic ' + Buffer.from('ayoub:' + password).toString('base64') } : {};
let win,
  tray,
  server,
  socket,
  quitting = false,
  queue = [],
  night = 0;
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => show());
app.on('activate', () => show());
app.on('window-all-closed', () => {});
app.on('before-quit', () => {
  quitting = true;
  socket?.close();
  server?.kill();
});
app.on('login', (e, contents, req, auth, callback) => {
  if (password && !auth.isProxy && new URL(req.url).origin === base.origin) {
    e.preventDefault();
    callback('ayoub', password);
  }
});
function show(section = '') {
  if (!win || win.isDestroyed()) {
    win = new BrowserWindow({
      title: 'Bureau',
      width: 1440,
      height: 900,
      backgroundColor: '#111729',
      webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
    });
    // Une page d'autorisation ou une source s'ouvre dans le navigateur de l'utilisateur, jamais dans l'app.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (new URL(url).origin !== base.origin) e.preventDefault();
    });
    win.webContents.session.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === 'clipboard-sanitized-write'));
    win.on('closed', () => {
      win = undefined;
    });
    // Sans paramètre, l'interface rouvre la dernière company vue.
    win.loadURL(base.origin + (measuring ? '/?company=demo' : '/') + section);
  } else {
    if (section) win.loadURL(base.origin + '/' + section);
    win.show();
    win.focus();
  }
}
function notify({ sound, morning, reminder, test }) {
  if (sound)
    execFile('/usr/bin/afplay', ['/System/Library/Sounds/Glass.aiff'], (err) => {
      if (measuring) {
        console.log('Test sonore, fenêtre fermée', !win, 'lecture terminée en ms', Date.now() - probe, 'succès', !err);
        app.quit();
      }
    });
  const title = test
    ? 'Bureau · Test du son'
    : morning
      ? 'Bureau · Pendant ton absence'
      : reminder
        ? 'Bureau · Rappel'
        : 'Bureau · Demandes';
  const n = new Notification({
    title,
    body: test ? 'Alerte du Mac' : (morning ? night + ' actions cette nuit · ' : '') + queue.length + ' demande(s) en attente',
    silent: true,
  });
  n.on('click', () => show(morning ? '#absence' : '#demandes'));
  n.show();
}
let probe = 0;
mkdirSync(data, { recursive: true, mode: 0o700 });
const stateFile = data + 'notifications.json';
let sent = { requests: {} };
if (!measuring && existsSync(stateFile)) sent = JSON.parse(readFileSync(stateFile, 'utf8'));
function processAlerts() {
  if (measuring || socket?.readyState !== WebSocket.OPEN) return;
  const before = JSON.stringify(sent);
  for (const alert of notices(queue, sent, Date.now(), sent.from, sent.to)) notify(alert);
  if (before !== JSON.stringify(sent)) writeFileSync(stateFile, JSON.stringify(sent), { mode: 0o600 });
}
/** Réglé dans le menu « Bureau », actif par défaut. Un moteur sur une autre machine ne retient pas ce Mac. */
const awakeFile = data + 'veille.json';
let stayAwake = true;
try {
  stayAwake = JSON.parse(readFileSync(awakeFile, 'utf8')).eveille !== false;
} catch {
  /* jamais réglé */
}
let awake;
function connect() {
  socket = new WebSocket(base.origin.replace(/^http/, 'ws') + '/api/mac', { headers });
  socket.on('message', (raw) => {
    const data = JSON.parse(raw.toString());
    if (data.test) {
      notify({ sound: true, test: true });
      return;
    }
    queue = data.requests;
    night = data.night;
    sent.from = data.from;
    sent.to = data.to;
    awake?.team(data.awake === true);
    tray.setTitle(queue.length ? 'Bureau • ' + queue.length : 'Bureau');
    processAlerts();
  });
  socket.on('error', () => socket.close());
  socket.on('close', () => {
    if (!quitting) {
      tray.setTitle('Bureau · hors ligne');
      setTimeout(connect, 2000);
    }
  });
}
async function online() {
  try {
    return (await fetch(base.origin + '/api/health', { headers, signal: AbortSignal.timeout(2000), redirect: 'error' })).ok;
  } catch {
    return false;
  }
}
/** Un port libre, le même tant que possible : l'adresse de retour d'un service y est enregistrée. */
async function freePort() {
  for (let port = 8787; port < 8800; port++) {
    const ok = await new Promise((done) => {
      const probe = createServer().once('error', () => done(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => done(true)));
    });
    if (ok) return port;
  }
  throw new Error('port');
}
let crashes = 0;
/** Le moteur tourne dans un processus à part, avec le Node livré dans l'app. */
function startServer() {
  if (quitting) return;
  const log = home + 'bureau.log';
  if (existsSync(log) && statSync(log).size > 5_000_000) renameSync(log, home + 'bureau.ancien.log');
  const out = openSync(log, 'a', 0o600);
  const { HOME, USER, TMPDIR, LANG } = process.env;
  server = spawn(process.execPath, [root + 'server/src/index.mjs'], {
    cwd: home,
    stdio: ['ignore', out, out],
    env: {
      HOME, USER, TMPDIR, LANG,
      PATH: '/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:/opt/homebrew/bin',
      ELECTRON_RUN_AS_NODE: '1',
      BUREAU_APP: '1',
      BUREAU_DATA: data,
      BUREAU_RECHERCHE: process.resourcesPath + '/recherche',
      PLAYWRIGHT_BROWSERS_PATH: home + 'navigateur',
      PORT: base.port,
      ...(trial ? { BUREAU_ESSAI: '1' } : {}),
    },
  });
  closeSync(out);
  const started = Date.now();
  server.once('exit', () => {
    if (quitting) return;
    if (Date.now() - started > 60000) crashes = 0;
    // Le journal et la file survivent à un arrêt brutal : relancer reprend où on en était.
    if (++crashes <= 3) return void setTimeout(startServer, 1000);
    const back = updates?.previous();
    const choice = dialog.showMessageBoxSync({
      type: 'error',
      message: 'Bureau n’arrive pas à démarrer.',
      detail: 'Tes companies ne sont pas touchées. Le détail est dans ' + log,
      buttons: back ? ['Revenir à la version ' + back, 'Quitter'] : ['Quitter'],
    });
    if (back && choice === 0) updates.rollback();
    else app.quit();
  });
}
let updates;
app
  .whenReady()
  .then(async () => {
    if (installed && !process.env.BUREAU_URL) {
      // La version Intel s'ouvre sur une puce Apple par émulation, mais la scène y est figée.
      if (app.runningUnderARM64Translation && versions && !trial) {
        const go = dialog.showMessageBoxSync({
          message: 'Ce Mac a une puce Apple.',
          detail: 'Ce Bureau est fait pour les Mac Intel. Télécharge la version Apple, puis glisse-la dans Applications à la place de celle-ci. Tes companies sont gardées.',
          buttons: ['Télécharger la version Apple', 'Quitter'],
        });
        if (go === 0) await shell.openExternal(`https://github.com/${versions}/releases/download/v${app.getVersion()}/Bureau-${app.getVersion()}-arm64.dmg`);
        return app.quit();
      }
      // Lancée depuis l'image disque, l'app ne pourrait pas se mettre à jour : elle se range d'abord.
      if (!app.isInApplicationsFolder() && !trial) {
        const go = dialog.showMessageBoxSync({ message: 'Ranger Bureau dans Applications ?', detail: 'C’est nécessaire pour recevoir les mises à jour.', buttons: ['Ranger et ouvrir', 'Quitter'] });
        if (go === 0) app.moveToApplicationsFolder();
        // Rangée, l'app se rouvre d'elle-même. Celle-ci s'arrête là : deux moteurs ne doivent jamais ouvrir les mêmes données.
        return app.quit();
      }
      base = new URL('http://127.0.0.1:' + (await freePort()));
      // Avant le moteur : si une nouvelle version ne démarre pas, le retour en arrière doit déjà être prêt.
      updates = startUpdates({ home, base: () => base.origin, quit: () => ((quitting = true), server?.kill()) });
      startServer();
      // Jusqu'à 90 s : sur un Mac lent, le premier lancement d'une version contrôle deux gros programmes de plus.
      for (const limit = Date.now() + 90000; !quitting && Date.now() < limit && !(await online()); ) await wait(200);
      // L'équipe travaille quand le Mac est allumé. Se règle ensuite dans le menu « Bureau ».
      if (!trial && !existsSync(home + 'demarrage.json')) {
        app.setLoginItemSettings({ openAtLogin: true });
        writeFileSync(home + 'demarrage.json', '{}', { mode: 0o600 });
      }
    } else if (!(await online()) && !process.env.BUREAU_URL) {
      const node = process.env.BUREAU_NODE ?? '/opt/homebrew/bin/node';
      server = spawn(node, ['server/src/index.ts'], { cwd: root, stdio: 'inherit' });
      for (let i = 0; i < 60 && !(await online()); i++) await wait(200);
    }
    tray = new Tray(nativeImage.createEmpty());
    tray.setTitle('Bureau');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Ouvrir Bureau', click: () => show() },
        { label: 'Demandes', click: () => show('#demandes') },
        { label: 'Tester le son', click: () => notify({ sound: true, test: true }) },
        { type: 'separator' },
        ...(installed
          ? [
              {
                label: 'Ouvrir au démarrage du Mac',
                type: 'checkbox',
                checked: app.getLoginItemSettings().openAtLogin,
                click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }),
              },
            ]
          : []),
        ...(local
          ? [
              {
                label: 'Garder le Mac éveillé quand l’équipe travaille (sur secteur)',
                type: 'checkbox',
                checked: stayAwake,
                click: (item) => {
                  stayAwake = item.checked;
                  writeFileSync(awakeFile, JSON.stringify({ eveille: stayAwake }), { mode: 0o600 });
                  awake?.apply();
                },
              },
            ]
          : []),
        { label: 'Quitter Bureau', click: () => app.quit() },
      ]),
    );
    if (local && !measuring) {
      awake = keepAwake({ blocker: powerSaveBlocker, monitor: powerMonitor, enabled: () => stayAwake });
      setInterval(awake.apply, 15000);
    }
    connect();
    setInterval(processAlerts, 15000);
    show();
    if (measuring) {
      await wait(2500);
      await win.webContents.executeJavaScript(
        "if(window.__bureauPlayer){__bureauPlayer.seek(Date.parse(__bureauPlayer.events[0].dayId + 'T11:19:58+01:00'));__bureauPlayer.setPlaying(true)}",
      );
      await wait(8500);
      console.log('Mesure Electron', await win.webContents.executeJavaScript('JSON.stringify(window.__bureau)'));
      win.close();
      await wait(500);
      probe = Date.now();
      const response = await fetch(base.origin + '/api/mac', {
        headers: { ...headers, 'Content-Type': 'application/json' },
        method: 'POST',
        body: '{}',
      });
      if (!response.ok) app.exit(1);
      setTimeout(() => app.exit(1), 5000);
    }
  })
  .catch(() => {
    console.error('Impossible d’ouvrir Bureau.');
    app.exit(1);
  });
