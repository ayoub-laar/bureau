/**
 * Développement : lance le serveur (journal, direct de la démo) et l'interface (Vite).
 *   npm run dev
 * L'interface est sur http://127.0.0.1:5173 ; elle passe par Vite pour joindre le serveur.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const children: ChildProcess[] = [];

function run(name: string, color: number, cmd: string, args: string[], cwd: string) {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, FORCE_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const prefix = `\x1b[${color}m${name}\x1b[0m │ `;
  const pipe = (stream: NodeJS.ReadableStream, out: NodeJS.WriteStream) => {
    let buf = '';
    stream.on('data', (d: Buffer) => {
      buf += d.toString();
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const l of lines) out.write(`${prefix}${l}\n`);
    });
  };
  pipe(child.stdout!, process.stdout);
  pipe(child.stderr!, process.stderr);
  child.on('exit', (code) => {
    process.stdout.write(`${prefix}arrêté (${code ?? 'signal'})\n`);
    for (const c of children) if (c !== child && !c.killed) c.kill();
    process.exitCode = code ?? 0;
  });
  children.push(child);
}

run('serveur', 36, process.execPath, ['--watch', 'src/index.ts'], `${root}server`);
run('web', 35, process.execPath, [`${root}node_modules/vite/bin/vite.js`], `${root}web`);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    for (const c of children) c.kill();
  });
}
