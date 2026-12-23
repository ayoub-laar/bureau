import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { release } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { claudeBinary, claudeEnvironment } from './claude.ts';

/**
 * Premier lancement : ce qui manque pour que l'équipe travaille, et comment l'obtenir sans
 * terminal. Aucun identifiant ne passe par Bureau : la connexion se fait sur la page d'Anthropic.
 */
export interface SetupState {
  /** `null` : abonnement connecté. Sinon, ce qui manque. */
  claude: string | null;
  login: 'non' | 'en-cours';
  browser: 'pret' | 'absent' | 'installation' | 'echec';
  progress?: number;
}

/**
 * macOS 13 : Playwright n'y propose plus de Chromium, alors que celui de macOS 14 y tourne (il
 * demande macOS 13, comme Electron). Sans cela, l'équipe n'aurait jamais de navigateur sur ces Macs.
 */
export const browserPlatform = (darwin = release(), arch: string = process.arch) =>
  darwin.startsWith('22.') ? { PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: 'mac14' + (arch === 'arm64' ? '-arm64' : '') } : {};

export class Setup {
  private check: () => Promise<string | null>;
  private claude: string | null = 'Vérification…';
  private at = 0;
  private login?: ReturnType<typeof spawn>;
  private installing = false;
  private failed = false;
  private progress = 0;
  constructor(check: () => Promise<string | null>) {
    this.check = check;
  }
  /** Relu au plus toutes les dix secondes, et tout de suite pendant une connexion. */
  async refresh(force = false) {
    if (force || this.login || (this.claude && Date.now() - this.at > 10000) || Date.now() - this.at > 300000) {
      this.at = Date.now();
      this.claude = await this.check().catch(() => 'Abonnement Claude impossible à vérifier.');
    }
    return this.claude;
  }
  /** Ce que l'écran Moteur affiche quand l'abonnement manque. */
  get connection() {
    return this.claude;
  }
  async state(): Promise<SetupState> {
    await this.refresh();
    return {
      claude: this.claude,
      login: this.login ? 'en-cours' : 'non',
      browser: this.installing ? 'installation' : existsSync(chromium.executablePath()) ? 'pret' : this.failed ? 'echec' : 'absent',
      progress: this.installing ? this.progress : undefined,
    };
  }

  /** Claude ouvre lui-même la page d'Anthropic et reçoit le retour. Bureau ne voit ni adresse, ni code. */
  connectClaude() {
    if (this.login) return;
    const proc = (this.login = spawn(claudeBinary(), ['auth', 'login', '--claudeai'], { env: claudeEnvironment(), stdio: 'ignore' }));
    const timer = setTimeout(() => proc.kill(), 10 * 60000);
    const end = () => {
      clearTimeout(timer);
      this.login = undefined;
      void this.refresh(true);
    };
    proc.once('exit', end);
    proc.once('error', end);
  }
  cancelLogin() {
    this.login?.kill();
  }

  /** Le Chromium de l'équipe, à part de celui de l'utilisateur. Téléchargé une fois, par Playwright. */
  installBrowser() {
    if (this.installing || existsSync(chromium.executablePath())) return;
    this.installing = true;
    this.failed = false;
    this.progress = 0;
    const cli = join(dirname(createRequire(createRequire(import.meta.url).resolve('playwright')).resolve('playwright-core/package.json')), 'cli.js');
    const { PATH, HOME, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, ELECTRON_RUN_AS_NODE } = process.env;
    const proc = spawn(process.execPath, [cli, 'install', '--no-shell', 'chromium'], {
      env: { PATH, HOME, TMPDIR, PLAYWRIGHT_BROWSERS_PATH, ELECTRON_RUN_AS_NODE, ...browserPlatform() },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.stdout.on('data', (d: Buffer) => {
      const all = [...d.toString().matchAll(/(\d{1,3})%/g)];
      if (all.length) this.progress = Number(all.at(-1)![1]);
    });
    const end = () => {
      this.installing = false;
      this.failed = !existsSync(chromium.executablePath());
    };
    proc.once('exit', end);
    proc.once('error', end);
  }
  close() {
    this.login?.kill();
  }
}
