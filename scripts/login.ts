/** Écrit le lanceur uniquement à la demande d'Ayoub. Chargé à la prochaine ouverture de session. */
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.platform !== 'darwin') throw new Error('Ce lanceur est réservé à macOS.');
const root = fileURLToPath(new URL('../', import.meta.url));
const dir = join(homedir(), 'Library', 'LaunchAgents');
const path = join(dir, 'local.bureau.desktop.plist');
const xml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
if (process.argv.includes('--retirer')) {
  rmSync(path, { force: true });
} else {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path,
    `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>local.bureau.desktop</string>
<key>WorkingDirectory</key><string>${xml(root)}</string>
<key>ProgramArguments</key><array><string>${xml(process.execPath)}</string><string>scripts/mac.ts</string></array>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(dirname(process.execPath))}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
<key>RunAtLoad</key><true/>
</dict></plist>`,
    { mode: 0o600 },
  );
}
