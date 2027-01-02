import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { release } from 'node:os';
import { dirname, join } from 'node:path';
import { chromium } from 'playwright';
import { PROVIDER_NAMES, type Provider } from '@bureau/shared';
import { codexBinary, codexEnvironment } from './codex.ts';
import { claudeBinary, claudeEnvironment } from './claude.ts';

/**
 * Premier lancement : ce qui manque pour que l'équipe travaille, et comment l'obtenir sans
 * terminal. Aucun identifiant ne passe par Bureau : chaque fournisseur ouvre sa page de connexion.
 */
export interface SetupState {
  /** `null` : abonnement connecté. Sinon, ce qui manque. */
  claude: string | null;
  gpt: string | null;
  connecting?: Provider;
  loginError?: string;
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

function startLogin(provider: Provider) {
  // Les deux programmes reçoivent eux-mêmes le retour dans le navigateur. Aucune sortie ni URL journalisée.
  return provider === 'gpt'
    ? spawn(codexBinary(), ['login'], { env: codexEnvironment(), stdio: 'ignore' })
    : spawn(claudeBinary(), ['auth', 'login', '--claudeai'], { env: claudeEnvironment(), stdio: 'ignore' });
}

type Checks = Record<Provider, () => Promise<string | null>>;

export class Setup {
  private checks: Checks;
  private startLogin: typeof startLogin;
  private status: Record<Provider, string | null> = { claude: 'Vérification…', gpt: 'Vérification…' };
  private at = { claude: 0, gpt: 0 };
  private pending: Partial<Record<Provider, Promise<void>>> = {};
  private login?: { provider: Provider; proc: ReturnType<typeof spawn> };
  private loginError?: string;
  private installing = false;
  private failed = false;
  private progress = 0;
  constructor(checks: Checks, login = startLogin) {
    this.checks = checks;
    this.startLogin = login;
  }

  /** Un contrôle en cours est partagé par les écrans. Après connexion, relire même si un ancien contrôle finit. */
  private async refreshOne(provider: Provider, force = false): Promise<void> {
    if (this.pending[provider]) {
      await this.pending[provider];
      if (!force) return;
    }
    const age = Date.now() - this.at[provider];
    if (!force && age < (this.status[provider] === null ? 300000 : 10000)) return;
    this.pending[provider] = this.checks[provider]()
      .catch(() => 'Abonnement ' + PROVIDER_NAMES[provider] + ' impossible à vérifier.')
      .then((result) => {
        this.status[provider] = result;
        this.at[provider] = Date.now();
        delete this.pending[provider];
      });
    await this.pending[provider];
  }
  async refresh() {
    await Promise.all([this.refreshOne('claude'), this.refreshOne('gpt')]);
  }
  connection(provider: Provider) {
    return this.status[provider];
  }
  async state(): Promise<SetupState> {
    await this.refresh();
    return {
      ...this.status,
      login: this.login ? 'en-cours' : 'non',
      connecting: this.login?.provider,
      loginError: this.loginError,
      browser: this.installing ? 'installation' : existsSync(chromium.executablePath()) ? 'pret' : this.failed ? 'echec' : 'absent',
      progress: this.installing ? this.progress : undefined,
    };
  }

  connect(provider: Provider) {
    if (this.login || this.status[provider] === null) return;
    this.loginError = undefined;
    let proc: ReturnType<typeof spawn>;
    try {
      proc = this.startLogin(provider);
    } catch {
      this.loginError = 'Connexion à ' + PROVIDER_NAMES[provider] + ' impossible. Réinstalle Bureau.';
      return;
    }
    this.login = { provider, proc };
    const timer = setTimeout(() => proc.kill(), 10 * 60000);
    const end = async () => {
      clearTimeout(timer);
      if (this.login?.proc !== proc) return;
      await this.refreshOne(provider, true);
      if (this.login?.proc !== proc) return;
      this.login = undefined;
      if (this.status[provider]) this.loginError = this.status[provider] + ' Réessaie la connexion.';
    };
    proc.once('exit', end);
    proc.once('error', end);
  }
  cancelLogin() {
    this.login?.proc.kill();
    this.login = undefined;
    this.loginError = undefined;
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
    this.cancelLogin();
  }
}
