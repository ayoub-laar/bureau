/** Vérifie le signal Web Audio avec et sans autorisation de lecture automatique. */
import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const executablePath = process.env.BROWSER ?? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

declare global {
  interface Window { audioMeter?: AnalyserNode }
}

async function checkPlayback(page: Page) {
  await page.getByRole('button', { name: 'Couper le son' }).waitFor();
  await page.waitForFunction(() => {
    const meter = window.audioMeter;
    if (meter?.context.state !== 'running') return false;
    const data = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(data);
    return data.some((sample) => Math.abs(sample) > 0.00001);
  });
  assert.equal(await page.evaluate(() => localStorage.getItem('bureau.sound')), '1');
}

for (const autoplay of [false, true]) {
  const policy = autoplay ? 'no-user-gesture-required' : 'document-user-activation-required';
  const browser = await chromium.launch({
    executablePath,
    args: ['--ignore-gpu-blocklist', '--use-angle=metal', '--mute-audio', `--autoplay-policy=${policy}`],
  });
  try {
    const context = await browser.newContext();
    context.setDefaultTimeout(10_000);
    await context.addInitScript(() => {
      // Le premier gain de chaque contexte est la sortie générale du moteur.
      window.AudioContext = class extends window.AudioContext {
        createGain() {
          const gain = super.createGain();
          if (window.audioMeter?.context !== this) {
            window.audioMeter = this.createAnalyser();
            gain.connect(window.audioMeter);
          }
          return gain;
        }
      };
    });
    const open = async () => {
      const page = await context.newPage();
      await page.goto(url);
      return page;
    };
    const first = await open();
    await first.getByRole('button', { name: 'Activer le son' }).click();
    await checkPlayback(first);
    await first.close();

    // Un nouvel onglet hérite du choix mémorisé, sans hériter du premier clic.
    const next = await open();
    if (!autoplay) await next.getByRole('button', { name: 'Reprendre le son' }).click();
    await checkPlayback(next);
    await next.close();

    const scene = await open();
    await scene.locator('canvas').click();
    await checkPlayback(scene);
    await scene.getByRole('button', { name: 'Couper le son' }).click();
    await scene.locator('canvas').click();
    await scene.getByRole('button', { name: 'Activer le son' }).waitFor();
    assert.equal(await scene.evaluate(() => localStorage.getItem('bureau.sound')), '0');
    console.log(`Son vérifié avec lecture automatique ${autoplay ? 'autorisée' : 'bloquée'}.`);
  } finally {
    await browser.close();
  }
}
