import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { hasSecret, officeAt, rosterOf, type BureauEvent, type Company } from '@bureau/shared';
import { Engine } from '../engine.ts';
import { Companies } from '../companies.ts';
import { buildApp } from '../app.ts';
import { DemoEngine } from '../demo.ts';
import { activeDecisions, context, lookup, MAX_CONTEXT } from '../memory.ts';
import { covered, withinBudget } from '../policy.ts';
import type { Call } from '../provider.ts';

const shop: Company = {
  id: 'coffret-test',
  name: 'Coffret & Co',
  team: 'shop-ecom',
  demo: false,
  kind: 'reelle',
  structureId: 'str_demo',
  claudeOnly: true,
  extras: false,
};
/** Un registre temporaire qui ne connaît que ce moteur et la démo. */
function office(e: Engine, demo: DemoEngine) {
  const companies = new Companies({ dir: mkdtempSync(join(tmpdir(), 'bureau-')) + '/', demo, provider: e['providers'].claude!, archives: false });
  companies.adopt(e);
  return companies;
}
const [nora, samir, lila, hugo, ines] = rosterOf(shop).map((m) => m.id) as [string, string, string, string, string];
const day = Date.parse('2026-03-01T10:00:00+01:00');
const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const budget = {
  amount: 0,
  days: 7,
  allocation: 'Interne',
  assumptions: 'Travail local',
  expected: 'Deux options',
  stop: 'Après sept jours',
  access: [],
};
const choice = { text: 'Comparer les coûts', owner: lila, due: 'demain', success: 'Deux offres', kind: 'redaction' };
const end = {
  ...speech,
  budget,
  summary: 'Deux offres à étudier',
  close: [],
  method: null,
  decisions: [choice, { ...choice, text: 'Faire une synthèse' }],
};
const plan = { ...speech, agenda: ['Produit'], convene: true, order: [samir, lila, hugo, ines], solo: null };
const work = { draft: 'Brouillon de test', ask_shareholder: null, contact: null };
const q = { kind: 'decision', question: 'Quelle cible ?', context: 'Lancement', blocked: 'Cible', options: ['A', 'B'], recommended: 0 };
const normal = (c: Call) => ({ found: undefined, plan, speak: speech, conclude: end, work, staff: { note: 'Note', staffing: [] }, admin: { note: 'Note', alerts: [] } })[c.turn];
const opened: Engine[] = [];
afterEach(() => {
  for (const e of opened.splice(0)) e.shutdown();
});
function setup(answer: (c: Call) => unknown = normal, mode = 'meeting', file = ':memory:') {
  let now = day;
  const run = vi.fn(async (c: Call) => {
    c.usage({ input: 10, output: 4, model: c.agent.model, context: c.prompt.length, effort: c.effort, usd: null, interrupted: false });
    return answer(c);
  });
  const provider = { run, check: async () => null };
  const e = new Engine(file, shop, provider, () => now);
  opened.push(e);
  e.command({ type: 'start', mode, objective: 'Trouver un premier produit' });
  const advance = async (ms = 60000) => {
    now += ms;
    await e.tick();
  };
  const steps = async (n: number) => {
    for (let i = 0; i < n; i++) await advance();
  };
  return { e, run, provider, advance, steps, now: () => now };
}
it('réunit les cinq collègues, attribue les dossiers, attend le dernier pour le café et borne le budget', async () => {
  const { e, run, steps } = setup();
  await steps(12);
  expect(
    new Set(
      e
        .events()
        .filter((x) => x.type === 'message.said')
        .map((x) => x.agentId),
    ).size,
  ).toBe(5);
  expect(activeDecisions(e.events())).toHaveLength(2);
  const own = e
    .events()
    .filter((x) => x.agentId === lila)
    .map((x) => x.type);
  expect(own.filter((t) => t === 'task.started')).toHaveLength(2);
  expect(own.indexOf('agent.idle')).toBeGreaterThan(own.lastIndexOf('task.ended'));
  expect(e.office.agents[lila]!.folders).toHaveLength(0);
  expect(run.mock.calls.map(([c]) => c.effort)).toEqual(['high', 'low', 'low', 'low', 'low', 'high', 'medium', 'medium']);
  const requestId = Object.keys(e.office.requests)[0];
  expect(() => e.command({ type: 'reply', requestId, text: 'accepte', amount: 1 })).toThrow();
  e.command({ type: 'reply', requestId, text: 'accepte', amount: 0 });
  expect(e.state.budget?.amount).toBe(0);
  expect(() => e.command({ type: 'reply', requestId, text: 'accepte' })).toThrow();
  const calls = run.mock.calls.length;
  expect(officeAt(shop, e.events(), Infinity)).toEqual(e.office);
  expect(run).toHaveBeenCalledTimes(calls);
  expect(() => e.db.exec('DELETE FROM events')).toThrow();
});
it('arbitrage solo, note et correction commune dès le tour suivant', async () => {
  const { e, run, advance } = setup((c) => (c.turn === 'plan' ? { ...plan, convene: false, solo: end } : normal(c)), 'auto');
  await advance();
  expect(e.events().some((x) => x.type === 'meeting.started')).toBe(false);
  expect(e.events().some((x) => x.type === 'note.sent')).toBe(true);
  e.command({ type: 'method', removed: false, skill: { ...e.office.skills[0], content: 'Utiliser uniquement le vouvoiement.' } });
  e.command({ type: 'effort', agentId: lila, value: 'max' });
  await advance();
  expect(run.mock.calls.at(-1)![0].prompt).toContain('vouvoiement');
  expect(run.mock.calls.at(-1)![0].effort).toBe('max');
  expect(run.mock.calls.at(-1)![0].method('arbitrage')).toBe('Indisponible');
});
it('écarte une réponse tardive, accepte la parole après une phrase, donne la priorité à la personne nommée', async () => {
  let finish!: (v: unknown) => void;
  let delay = true;
  const { e, run, advance } = setup((c) =>
    delay
      ? new Promise((r) => {
          finish = r;
        })
      : normal(c),
  );
  e.command({ type: 'say', mode: 'crise', text: 'Stock suspendu' });
  await advance();
  const pending = advance();
  expect(run).toHaveBeenCalledTimes(1);
  e.command({ type: 'say', mode: 'parler', text: 'Lila, que proposes-tu ?' });
  expect(run.mock.calls[0]![0].signal.aborted).toBe(true);
  delay = false;
  finish({ ...speech, text: 'Réponse abandonnée' });
  await pending;
  expect(JSON.stringify(e.events())).not.toContain('abandonnée');
  expect(e.events().some((x) => x.type === 'usage.recorded' && x.payload.interrupted)).toBe(true);
  await advance();
  expect(run.mock.calls.at(-1)![0].agent.id).toBe(lila);
  expect(run.mock.calls.at(-1)![0].prompt).toContain('que proposes-tu');
  e.command({ type: 'say', mode: 'parler', text: 'Je veux une alternative' });
  expect(e.events().at(-1)?.type).toBe('usage.recorded');
  await advance();
  await advance();
  expect(run.mock.calls.at(-1)![0].agent.id).toBe(nora);
  expect(e.state.meeting?.turns).toBe(2);
});
it('ne suppose aucune réponse après deux minutes', async () => {
  const { e, run, advance } = setup(() => ({ ...speech, ask_shareholder: q }));
  e.command({ type: 'say', mode: 'crise', text: 'On tranche' });
  await advance();
  await advance();
  await advance(119999);
  expect(run).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(run).toHaveBeenCalledTimes(2);
  expect(e.events().filter((x) => x.type === 'help.answered')).toHaveLength(0);
  expect(Object.keys(e.office.requests)).toHaveLength(2);
});
it('pause, reprise, quota et arrêt bloquent les nouveaux appels', async () => {
  const { e, run, advance, now } = setup();
  e.command({ type: 'pause' });
  await advance();
  expect(run).not.toHaveBeenCalled();
  e.command({ type: 'resume' });
  run.mockImplementationOnce(async (c) => {
    c.limit('session', new Date(now() + 60000).toISOString());
    throw new Error();
  });
  await advance();
  await advance(59999);
  expect(run).toHaveBeenCalledTimes(1);
  expect(Object.values(e.office.agents).every((a) => a.asleep)).toBe(true);
  await advance(1);
  expect(run).toHaveBeenCalledTimes(2);
  e.command({ type: 'stop' });
  await advance();
  expect(run).toHaveBeenCalledTimes(2);
});
/** Fable demande des crédits payants : l'adaptateur Claude lève alors « model ». */
const noFable = (c: Call) => {
  if (c.agent.model === 'fable') throw new Error('model');
  return normal(c);
};
const asks = (e: Engine) => e.events().filter((x) => x.type === 'help.requested' && x.payload.options.some((o) => o.id === 'switch'));
it('un modèle hors abonnement ne bloque que son employé, jusqu’à la réponse', async () => {
  const { e, run, steps } = setup(noFable);
  e.command({ type: 'member', member: { ...e.office.members[lila]!, model: 'fable' } });
  await steps(16);
  // La réunion se tient sans elle, personne ne dort et le moteur n'est pas en pause.
  expect(e.events().some((x) => x.type === 'meeting.ended')).toBe(true);
  expect(new Set(e.events().flatMap((x) => (x.type === 'message.said' ? [x.agentId] : [])))).toEqual(new Set([nora, samir, hugo, ines]));
  expect(e.office.limits).toEqual({});
  expect(e.office.paused).toBeNull();
  expect(Object.values(e.office.agents).some((a) => a.asleep)).toBe(false);
  // Une seule demande, un seul appel perdu. Ses tâches l'attendent.
  expect(asks(e)).toHaveLength(1);
  expect(run.mock.calls.filter(([c]) => c.agent.id === lila)).toHaveLength(1);
  expect(e.office.agents[lila]!.folders).toHaveLength(2);
  // Un message à un collègue passe devant celui qui l'attend.
  e.command({ type: 'say', mode: 'a', to: lila, text: 'Où en es-tu ?' });
  e.command({ type: 'say', mode: 'a', to: ines, text: 'Et toi ?' });
  await steps(2);
  expect(run.mock.calls.at(-1)![0].agent.id).toBe(ines);
  const requestId = e.office.agents[lila]!.request!.id;
  expect(() => e.command({ type: 'reply', requestId, text: 'À toi de décider' })).toThrow();
  e.command({ type: 'reply', requestId, text: 'Passer sur Opus' });
  expect(e.office.members[lila]!.model).toBe('opus');
  await steps(8);
  expect(e.office.agents[lila]!.folders).toHaveLength(0);
  expect(asks(e)).toHaveLength(1);
  expect(officeAt(shop, e.events(), Infinity)).toEqual(e.office);
});
it('réessayer redemande une fois, changer la fiche répond à la demande', async () => {
  const { e, run, steps } = setup(noFable);
  const fable = { ...e.office.members[lila]!, model: 'fable' as const };
  e.command({ type: 'member', member: fable });
  await steps(16);
  e.command({ type: 'reply', requestId: e.office.agents[lila]!.request!.id, text: 'Réessayer Fable' });
  await steps(4);
  expect(asks(e)).toHaveLength(2);
  expect(run.mock.calls.filter(([c]) => c.agent.id === lila)).toHaveLength(2);
  // Une autre modification de la fiche ne change rien : le modèle est le même.
  e.command({ type: 'member', member: { ...fable, role: 'Rédaction' } });
  expect(e.office.agents[lila]!.request).not.toBeNull();
  e.command({ type: 'member', member: { ...fable, model: 'sonnet' } });
  expect(e.office.agents[lila]!.request).toBeNull();
  await steps(4);
  expect(e.office.agents[lila]!.folders).toHaveLength(0);
});
it('la direction sans modèle attend une réponse, puis reprend là où elle en était', async () => {
  const { e, run, steps } = setup(noFable);
  e.command({ type: 'member', member: { ...e.office.members[nora]!, model: 'fable' } });
  await steps(5);
  expect(run).toHaveBeenCalledTimes(1);
  expect(e.office.paused).toBeNull();
  e.command({ type: 'say', mode: 'crise', text: 'Que se passe-t-il ?' });
  await steps(5);
  expect(run).toHaveBeenCalledTimes(1);
  e.command({ type: 'reply', requestId: e.office.agents[nora]!.request!.id, text: 'Passer sur Opus' });
  await steps(3);
  expect(run.mock.calls[1]![0].agent).toMatchObject({ id: nora, model: 'opus', lead: true });
  // La réunion de crise demandée entre-temps se tient enfin.
  expect(new Set(run.mock.calls.slice(1).map(([c]) => c.agent.id)).size).toBeGreaterThan(1);
  expect(asks(e)).toHaveLength(1);
});
it('un modèle GPT hors abonnement propose un autre GPT et attend l’accord', async () => {
  const { e, run, steps } = setup((c) => {
    if (c.agent.model === 'astra') throw new Error('model');
    return normal(c);
  });
  e.command({ type: 'member', member: { ...e.office.members[nora]!, model: 'astra' } });
  await steps(5);
  expect(run).toHaveBeenCalledOnce();
  const request = e.office.agents[nora]!.request!;
  expect(JSON.stringify(request)).not.toContain('Claude');
  e.command({ type: 'reply', requestId: request.id, text: 'Passer sur GPT Sol' });
  await steps(2);
  expect(run.mock.calls[1]![0].agent).toMatchObject({ model: 'sol', lead: true });
});
it('redémarrage pendant un tour incertain, sans double exécution', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-test-'));
  const file = join(dir, 'journal.sqlite');
  let done!: (v: unknown) => void;
  const { e, advance, provider, run, now } = setup(() => new Promise((r) => (done = r)), 'meeting', file);
  const pending = advance();
  e.shutdown();
  opened.pop();
  done(plan);
  await pending;
  const next = new Engine(file, shop, provider, now);
  await next.tick();
  expect(next.runId).toBe(e.runId);
  expect(next.state.recovery).toBeTruthy();
  expect(run).toHaveBeenCalledTimes(1);
  next.shutdown();
  rmSync(dir, { recursive: true });
});
it('borne les interventions, les mots et les tours par employé', async () => {
  const { e, steps } = setup((c) =>
    c.turn === 'plan'
      ? { ...plan, order: [samir, samir, samir, samir, lila, lila, lila, hugo, hugo, ines] }
      : c.turn === 'speak'
        ? { ...speech, text: 'mot '.repeat(99) }
        : normal(c),
  );
  await steps(15);
  const messages = e.events().filter((x) => x.type === 'message.said');
  expect(messages.length).toBeLessThanOrEqual(12);
  expect(messages.filter((x) => x.agentId === samir)).toHaveLength(3);
  expect(messages.every((x) => x.payload.text.split(/\s+/).length <= 80)).toBe(true);
});
it('une réponse débloque la tâche et les trois échecs imposent une demande', async () => {
  let attempts = 0;
  const { e, steps, advance } = setup((c) => {
    if (c.turn !== 'work') return normal(c);
    attempts++;
    if (attempts === 1) return { ...work, ask_shareholder: q };
    if (attempts <= 4) throw new Error();
    return work;
  });
  await steps(13);
  const pending = Object.values(e.office.requests).filter((r) => r.kind === 'help');
  expect(pending).toHaveLength(2);
  e.command({ type: 'reply', requestId: pending[0]!.id, text: 'A' });
  await advance();
  expect(e.office.agents[lila]!.folders).toHaveLength(1);
});
it('gardes sur les engagements et les plafonds', () => {
  const r = { id: 'r', agent: lila, site: 'interne', action: 'publier-brouillon', amount: 0, perDay: 2 };
  expect(covered(r, [r], { r: 1 })).toEqual(r);
  expect(covered(r, [r], { r: 2 })).toBeUndefined();
  expect(covered(r, [], {})).toBeUndefined();
  for (const action of ['engagement', 'refus', 'supprimer', 'inconnue'])
    expect(covered({ ...r, action }, [{ ...r, action }], {})).toBeUndefined();
  expect(withinBudget(10, 3, { amount: 12, until: day + 1 }, 15, day)).toBe(false);
  expect(withinBudget(9, 3, { amount: 12, until: day + 1 }, 15, day)).toBe(true);
});
it('borne six mois sans perdre la décision active, le résumé récent ni la recherche', () => {
  const { e } = setup();
  const history: BureauEvent[] = e.events();
  const head = history[0]!;
  for (let i = 0; i < 183; i++) {
    const at = new Date(day + i * 86400000).toISOString();
    history.push({ ...head, at, dayId: at.slice(0, 10), type: 'day.ended', payload: { summary: 'Bilan ' + i + ' ' + 'x'.repeat(460) } });
  }
  history.push({
    ...head,
    type: 'decision.made',
    payload: { decisionId: 'un', text: 'Garder les rubans', success: 'Deux prototypes', owner: nora, due: 'demain' },
  });
  const state = officeAt(shop, history, Infinity);
  state.dayId = '2026-08-31';
  const text = context(history, state, rosterOf(shop), rosterOf(shop)[0]!, 'Bilan', []);
  expect(text.length).toBeLessThanOrEqual(MAX_CONTEXT);
  expect(text).toContain('Garder les rubans');
  const data = JSON.parse(text);
  expect(data.jours).toHaveLength(3);
  expect(data.semaines.length).toBeGreaterThanOrEqual(4);
  expect(data.mois).toHaveLength(5);
  expect(lookup(history, 'Bilan 10 ')).toContain('Bilan 10 ');
});
it('bloque les secrets, les origines étrangères et les réponses non autorisées', async () => {
  const { e } = setup();
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const app = await buildApp(office(e, demo), { logLevel: 'silent', auth: 'test-local-uniquement' });
  const payload = { type: 'say', mode: 'tous', text: 'mot de passe : essai' };
  expect(hasSecret(payload)).toBe(true);
  expect(() => e.command(payload)).toThrow();
  expect(JSON.stringify(e.events())).not.toContain('essai');
  expect((await app.inject({ url: '/api/engine?company=coffret-test' })).statusCode).toBe(401);
  expect((await app.inject({ url: '/api/engine?company=coffret-test', method: 'POST', payload, headers: { origin: 'https://example.com' } })).statusCode).toBe(
    403,
  );
  expect((await app.inject({ url: '/api/engine?company=coffret-test', headers: { host: 'example.com' } })).statusCode).toBe(403);
  demo.stop();
  await app.close();
});
it('les apartés restent courts et les demandes ouvertes remontent au tour de Nora', async () => {
  const { e, run, steps, advance } = setup((c) =>
    c.turn === 'work'
      ? { ...work, contact: { by: 'aparte', to: hugo, text: 'Confirmer le format du document', pending: true } }
      : normal(c),
  );
  await steps(23);
  const asides = e.events().filter((x) => x.type === 'aside.started');
  expect(asides).toHaveLength(2);
  for (const a of asides) {
    expect(e.events().filter((x) => x.type === 'message.said' && x.payload.asideId === a.payload.asideId)).toHaveLength(4);
  }
  e.command({ type: 'priorities' });
  await advance();
  expect(JSON.parse(run.mock.calls.at(-1)![0].prompt).demandes.join(' ')).toContain('Confirmer le format');
});
it('une règle de partage interne est appliquée puis révoquée au tour suivant', async () => {
  const toShare = { ...choice, text: 'Partager mon brouillon' };
  const { e, advance } = setup(
    (c) => (c.turn === 'plan' ? { ...plan, convene: false, solo: { ...end, decisions: [toShare, toShare, toShare] } } : normal(c)),
    'solo',
  );
  await advance();
  await advance();
  const request = e.events().find((x) => x.type === 'approval.requested' && x.payload.action === 'publier-brouillon')!;
  expect(request.type).toBe('approval.requested');
  if (request.type !== 'approval.requested') return;
  e.command({ type: 'reply', requestId: request.payload.requestId, text: 'accepte', perDay: 3 });
  await advance();
  expect(e.events().filter((x) => x.type === 'note.sent' && x.agentId === lila)).toHaveLength(2);
  e.command({ type: 'revoke', rule: request.payload.requestId });
  await advance();
  expect(e.events().filter((x) => x.type === 'approval.requested' && !!x.payload.taskId)).toHaveLength(2);
});
it('la note à tous attend le tour suivant et Parler à Hugo obtient une réponse publique', async () => {
  const { e, run, advance } = setup();
  e.command({ type: 'say', mode: 'a', to: hugo, text: 'Ton avis sur la mise en page ?' });
  await advance();
  expect(run.mock.calls[0]![0].agent.id).toBe(hugo);
  expect(e.events().some((x) => x.type === 'shareholder.said' && x.payload.to === hugo)).toBe(true);
  expect(e.events().some((x) => x.type === 'message.said' && x.agentId === hugo)).toBe(true);
  e.command({ type: 'say', mode: 'tous', text: 'Gardons les brouillons.' });
  await advance();
  expect(run.mock.calls[1]![0].prompt).toContain('Gardons les brouillons.');
});
it('le bilan daté et les décisions sont encore là le lendemain', async () => {
  const { e, advance, steps, run } = setup(
    (c) => (c.turn === 'plan' ? { ...plan, convene: false, solo: { ...end, decisions: [choice] } } : normal(c)),
    'auto',
  );
  await steps(3);
  e.command({ type: 'close' });
  await advance();
  expect(e.office.day).toBe('ferme');
  await advance(86400000);
  await advance(60000);
  expect(e.office.day).toBe('ouvert');
  const prompt = JSON.parse(run.mock.calls.at(-1)![0].prompt);
  expect(prompt.jours[0].text).toBe(end.summary);
  expect(prompt.decisions[0].text).toBe(choice.text);
});
it('un arrêt en pleine réflexion interrompt le fournisseur et impose une vérification', async () => {
  let finish!: (v: unknown) => void;
  const { e, advance, run } = setup(() => new Promise((r) => (finish = r)));
  const pending = advance();
  e.command({ type: 'stop' });
  expect(run.mock.calls[0]![0].signal.aborted).toBe(true);
  finish(plan);
  await pending;
  expect(e.office.meeting).toBeNull();
  expect(e.state.recovery).toBeTruthy();
  expect(() => e.command({ type: 'resume' })).toThrow();
});
it('les deux journaux restent séparés et la reprise WebSocket ne consomme aucun tour', async () => {
  const { e, run, advance } = setup();
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const app = await buildApp(office(e, demo), { logLevel: 'silent' });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const address = app.server.address();
  if (!address || typeof address === 'string') throw new Error();
  const url = 'ws://127.0.0.1:' + address.port + '/api/live?company=coffret-test';
  function hello(seq: number) {
    return new Promise<{ events: BureauEvent[]; company: typeof shop; reset: boolean }>((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe', runId: e.runId, afterSeq: seq }));
      ws.onerror = () => reject(new Error('WebSocket'));
      ws.onmessage = (m) => {
        resolve(JSON.parse(String(m.data)));
        ws.close();
      };
    });
  }
  try {
    const first = await hello(0);
    expect(first.company.demo).toBe(false);
    expect(run).not.toHaveBeenCalled();
    await advance();
    const missed = await hello(first.events.length);
    expect(missed.reset).toBe(false);
    expect([...first.events, ...missed.events]).toEqual(e.events());
    expect(run).toHaveBeenCalledTimes(1);
  } finally {
    demo.stop();
    await app.close();
  }
});
it('ne valide pas une dépense ni une règle permanente dans une réponse libre', async () => {
  const { e, steps } = setup();
  await steps(9);
  const requestId = Object.keys(e.office.requests)[0];
  expect(() => e.command({ type: 'reply', requestId, text: 'À toi de décider' })).toThrow();
  expect(() => e.command({ type: 'reply', requestId, text: 'accepte', perDay: 1 })).toThrow();
  expect(e.info().budget).toBeNull();
  expect(e.info().rules).toHaveLength(0);
});
it('Nora remet les dossiers à chaque poste avant le premier brouillon, une crise passe en priorité', async () => {
  const decisions = [samir, lila, hugo, ines].map((owner) => ({ ...choice, owner }));
  const { e, run, advance } = setup(
    (c) => (c.turn === 'plan' ? { ...plan, convene: false, solo: { ...end, decisions } } : normal(c)),
    'solo',
  );
  await advance();
  expect(e.office.errands.map((x) => x.host)).toEqual([samir, lila, hugo, ines]);
  await advance(12000);
  expect(run).toHaveBeenCalledTimes(1);
  expect(e.events().some((x) => x.type === 'agent.idle')).toBe(false);
  e.command({ type: 'say', mode: 'crise', text: 'Attention au stock' });
  expect(e.office.meeting?.kind).toBe('crise');
  expect(e.office.errands).toHaveLength(0);
  expect(e.office.agents[ines]!.folders).toHaveLength(1);
});
it('fait remonter une note non résolue à 14 h une seule fois, jusqu’à sa résolution explicite', async () => {
  let plans = 0;
  const { e, run, advance } = setup((c) => {
    if (c.turn === 'plan') {
      plans++;
      return { ...plan, convene: false, solo: { ...end, decisions: plans === 1 ? [choice] : [], resolved: plans === 3 ? [1] : [] } };
    }
    return { ...work, contact: { by: 'note', to: hugo, text: 'Quel ruban ?', pending: true } };
  }, 'auto');
  await advance();
  await advance();
  await advance(4 * 3600000);
  expect(JSON.parse(run.mock.calls.at(-1)![0].prompt).instruction).toContain('Point rapide');
  expect(e.state.needs).toHaveLength(1);
  await advance();
  expect(plans).toBe(2);
  e.command({ type: 'priorities' });
  await advance();
  expect(JSON.parse(run.mock.calls.at(-1)![0].prompt).demandes.join(' ')).toContain('Quel ruban');
  expect(e.state.needs).toHaveLength(0);
});
