/** Deux journaux isolés, même brief et mêmes méthodes. S'arrêter avant le premier brouillon. */
import { existsSync, mkdirSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { parseEvent, type BureauEvent, type Company } from '@bureau/shared';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { Engine } from '../server/src/engine.ts';
import { Claude } from '../server/src/claude.ts';
import { activeDecisions } from '../server/src/memory.ts';

/** Les essais de comparaison portent sur la company inventée de l'étape 2. */
const essai: Company = {
  id: 'coffret-claude',
  name: 'Coffret & Co',
  team: 'shop-ecom',
  demo: false,
  kind: 'archive',
  structureId: 'str_demo',
  claudeOnly: true,
  extras: false,
};

const objective =
  'Coffret & Co démarre sans clients ni accès externe. Choisir entre un coffret gourmand et un coffret papeterie. Concevoir un test réversible de 7 jours pour obtenir 10 intentions d’achat qualifiées sans publicité ni dépense. Ne publier ni contacter personne. Définir les brouillons, les hypothèses, le seuil de décision et la méthode de comptage.';
const root = fileURLToPath(new URL('../data/comparaisons/', import.meta.url));
process.umask(0o077);
const review = process.argv[2] === '--rapport';
if (process.argv.length > 2 && !review) throw new Error('Option inconnue, aucun appel effectué.');
const latest = () => {
  const name = readdirSync(root)
    .sort()
    .reverse()
    .find((d) => existsSync(root + d + '/meeting.json') && existsSync(root + d + '/solo.json'));
  if (!name) throw new Error('Aucun essai terminé.');
  return root + name + '/';
};
const dir = review ? latest() : root + new Date().toISOString().replaceAll(':', '-') + '/';
if (!review) mkdirSync(dir, { recursive: true });
function fromDisk(mode: 'solo' | 'meeting') {
  const db = new DatabaseSync(dir + mode + '.sqlite', { readOnly: true });
  try {
    const events = db
      .prepare('SELECT body FROM events ORDER BY seq')
      .all()
      .map((row) => parseEvent(JSON.parse(String(row.body))));
    return report(mode, events);
  } finally {
    db.close();
  }
}
async function run(mode: 'solo' | 'meeting') {
  if (review) return fromDisk(mode);
  const e = new Engine(dir + mode + '.sqlite', essai, new Claude());
  try {
    e.command({ type: 'start', mode, objective });
    const deadline = Date.now() + 20 * 60 * 1000;
    while (e.state.plan || e.state.meeting) {
      if (e.office.paused || e.office.limits.claude || Date.now() > deadline) {
        console.log(e.office.quotas.claude ?? 'Jauges non disponibles');
        throw new Error(e.office.limits.claude ? 'Quota atteint' : (e.office.paused?.reason ?? 'Temps maximum atteint'));
      }
      await wait(Math.max(0, e.state.after - Date.now()));
      const before = e.office.seq;
      await e.tick();
      const last = e
        .events(before)
        .filter((x) => x.type === 'usage.recorded')
        .at(-1);
      if (last) console.log(mode, last.agentId, last.payload.model, last.payload.input, last.payload.output);
    }
    const result = report(mode, e.events());
    writeFileSync(dir + mode + '.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    return result;
  } finally {
    e.shutdown();
  }
}
function report(mode: 'solo' | 'meeting', events: BureauEvent[]) {
  const calls = events.filter((x) => x.type === 'usage.recorded');
  const gauges = events.filter((x) => x.type === 'quota.updated').map((e) => e.payload);
  const note = events.find((e) => e.type === 'note.sent');
  const end = events.find((e) => e.type === 'meeting.ended');
  const result = {
    summary: end?.payload.summary ?? note?.payload.text,
    questions: events.filter((e) => e.type === 'help.requested').map((e) => e.payload.question),
    mode,
    objective: events.find((e) => e.type === 'day.started')?.payload.goal.title,
    decisions: activeDecisions(events),
    messages: events.filter((e) => e.type === 'message.said' || e.type === 'note.sent').length,
    agents: [...new Set(calls.map((x) => x.agentId))],
    tours: calls.length,
    input: calls.reduce((n, c) => n + c.payload.input, 0),
    output: calls.reduce((n, c) => n + c.payload.output, 0),
    before: gauges[0] ?? null,
    after: gauges.length > 1 ? gauges.at(-1) : null,
  };
  return result;
}
try {
  const solo = await run('solo');
  const meeting = await run('meeting');
  console.log('Rapport', dir);
  if (
    !solo.objective ||
    solo.objective !== meeting.objective ||
    !solo.decisions.length ||
    !meeting.decisions.length ||
    meeting.agents.length !== 5
  )
    throw new Error('Résultat incomplet');
  const target = fileURLToPath(new URL('../data/comparaison.json', import.meta.url));
  writeFileSync(dir + 'resultat.tmp', JSON.stringify({ solo, meeting }));
  renameSync(dir + 'resultat.tmp', target);
} catch (error) {
  console.error('Comparaison non terminée.', error instanceof Error ? error.message : '');
  process.exitCode = 1;
}
