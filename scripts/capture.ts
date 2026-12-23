/**
 * Captures réelles de la scène, pour la juger sur images et non sur le code.
 *   node scripts/capture.ts <dossier> <étapes.json> [url]
 * Étapes : { "wait": ms } | { "eval": "code JS" } | { "shot": "nom.png" } | { "log": "code JS" } | { "hover": "sélecteur" }
 *          | { "until": "condition JS", "timeout": ms } (attend qu'un moment précis de la scène arrive)
 * Utilise le moteur Chromium de Brave (ou BROWSER=/chemin), sans toucher au profil de l'utilisateur.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [outDir, stepsPath, url = 'http://127.0.0.1:5173/'] = process.argv.slice(2);
if (!outDir || !stepsPath) {
  console.error('usage: node scripts/capture.ts <dossier> <étapes.json> [url]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
const steps = JSON.parse(readFileSync(stepsPath, 'utf8')) as Record<string, unknown>[];
const executablePath = process.env.BROWSER ?? '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser';

// Profil neuf à chaque fois : aucun onglet restauré qui tournerait en parallèle.
const profile = mkdtempSync(join(tmpdir(), 'bureau-capture-'));
const ctx = await chromium.launchPersistentContext(profile, {
  executablePath,
  headless: process.env.HEADED ? false : true,
  viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 800) },
  deviceScaleFactor: Number(process.env.DPR ?? 1),
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'],
  ...(process.env.VIDEO ? { recordVideo: { dir: process.env.VIDEO, size: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 800) } } } : {}),
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on('pageerror', (e) => console.error('[pageerror]', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error('[console]', m.text());
});
await page.goto(url, { waitUntil: 'networkidle' });
for (const step of steps) {
  if (typeof step.wait === 'number') await page.waitForTimeout(step.wait);
  if (typeof step.until === 'string') {
    const ok = await page
      .waitForFunction(step.until, undefined, { timeout: typeof step.timeout === 'number' ? step.timeout : 60000, polling: 100 })
      .then(() => true)
      .catch(() => false);
    if (!ok) console.error('[until] délai dépassé :', step.until);
  }
  if (typeof step.hover === 'string') await page.hover(step.hover, { force: true });
  if (typeof step.eval === 'string') await page.evaluate(step.eval);
  if (typeof step.log === 'string') console.log(JSON.stringify(await page.evaluate(step.log)));
  if (typeof step.shot === 'string') {
    await page.screenshot({ path: join(outDir, step.shot) });
    console.log('capture', step.shot);
  }
}
await ctx.close();
rmSync(profile, { recursive: true, force: true });
