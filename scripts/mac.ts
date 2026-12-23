import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const env: NodeJS.ProcessEnv = { ...process.env, BUREAU_NODE: process.execPath };
delete env.ELECTRON_RUN_AS_NODE;
const electron = createRequire(import.meta.url)('electron') as string;
const proc = spawn(electron, ['desktop/main.mjs', ...process.argv.slice(2)], {
  env,
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  stdio: 'inherit',
});
proc.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
