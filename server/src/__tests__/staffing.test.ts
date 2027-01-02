import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { suggestTeam, type BureauEvent, type Creation, type Proposal } from '@bureau/shared';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { buildApp } from '../app.ts';
import type { Engine } from '../engine.ts';
import type { Call } from '../provider.ts';

const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const budget = { amount: 0, days: 14, allocation: 'Organique', assumptions: 'Jour 0', expected: 'Ventes', stop: '14 jours', access: [] };
const hire: Proposal = {
  kind: 'embauche',
  agent: null,
  revises: null,
  need: 'Les messages clients attendent plus de deux heures. La direction ne peut pas les traiter en plus de la stratégie.',
  name: 'Emma',
  role: 'Service client',
  mission: 'Répond aux clientes en moins de deux heures.',
  model: 'haiku',
  temperament: 'patiente',
  temporary: true,
  until: '2026-03-06',
  expected: 'Toutes les demandes traitées en moins de deux heures',
  measure: 'Délai de première réponse',
  review: '2026-03-04',
  access: ['Messagerie de la boutique, en écriture'],
  quota: 'Haiku, une dizaine de tours par jour',
  spend: 0,
  takeover: null,
};
const opened: Companies[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.shutdown();
});

type Script = (c: Call, n: number) => unknown;
function setup(script: Script, members = suggestTeam({ type: 'boutique', stage: 'existant' }).slice(0, 1), mode: Creation['teamMode'] = 'directeur', only?: Creation['only']) {
  let now = Date.parse('2026-03-02T10:00:00+01:00');
  const calls: Call[] = [];
  const provider = {
    check: async () => null,
    run: async (c: Call) => {
      calls.push(c);
      return script(c, calls.length);
    },
  };
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const companies = new Companies({ dir: mkdtempSync(join(tmpdir(), 'bureau-')) + '/', demo, provider, now: () => now, archives: false });
  opened.push(companies);
  const company = companies.found({
    name: 'Atelier',
    accent: '#d97757',
    structure: { create: { name: 'Micro', holder: 'Ayoub', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'trimestriel' } },
    project: { type: 'boutique', stage: 'existant', detail: '' },
    objective: { result: '100 ventes par mois', metric: 'Ventes', target: 100, deadline: '2026-06-30' },
    vision: '',
    hours: { mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5, 6, 7] },
    access: [],
    teamMode: mode,
    only,
    members,
    start: true,
  });
  const e = companies.engine(company.id)!;
  const run = async (n = 6, ms = 60000) => {
    for (let i = 0; i < n; i++) {
      now += ms;
      await e.tick();
    }
  };
  return { e, calls, run, companies, setNow: (t: number) => (now = t) };
}
/** Premier tour de la direction : une proposition de recrutement et le budget. */
const founding =
  (staffing: Proposal[] = [hire]): Script =>
  (c) =>
    c.turn === 'plan'
      ? { ...speech, agenda: ['Organisation'], convene: false, order: [], solo: { summary: 'Organisation', close: [], method: null, budget, decisions: [], staffing } }
      : c.turn === 'staff'
        ? { note: 'Révision faite.', staffing: [{ ...hire, model: 'sonnet', revises: null }] }
        : speech;
const staffingRequest = (e: Engine) =>
  e.events().findLast((x): x is BureauEvent & { type: 'approval.requested' } => x.type === 'approval.requested' && !!x.payload.staffing)!;

it('sur ChatGPT seul, la fiche proposée, le quota estimé et la recrue validée restent sur GPT', async () => {
  const { e, run } = setup(founding(), undefined, 'directeur', 'gpt');
  await run();
  const req = staffingRequest(e);
  expect(req.payload.staffing).toMatchObject({ member: { model: 'luna' }, estimate: { provider: 'gpt' } });
  e.command({ type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 1 });
  expect(e.team.map((m) => m.model)).toEqual(['astra', 'luna']);
});

it('une embauche validée crée exactement un employé, sans accès ni plafond en plus', async () => {
  const { e, run, companies } = setup(founding());
  await run();
  const req = staffingRequest(e);
  const st = req.payload.staffing!;
  expect(st.member?.name).toBe('Emma');
  expect(st.estimate).toMatchObject({ provider: 'claude', measured: false });
  expect(e.ids).toEqual(['agt_nora']);
  const before = { ...e.info(), ceiling: e.state.ceiling, rules: e.state.rules, budget: e.state.budget };
  // « À toi de décider » ou une autre version ne valent jamais validation.
  expect(() => e.command({ type: 'reply', requestId: req.payload.requestId, text: 'À toi de décider', version: 1 })).toThrow();
  expect(() => e.command({ type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 2 })).toThrow();
  e.command({ type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 1 });
  expect(() => e.command({ type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 1 })).toThrow();
  const app = await buildApp(companies, { logLevel: 'silent' });
  const again = await app.inject({ url: '/api/engine?company=' + e.company.id, method: 'POST', payload: { type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 1 } });
  expect(again.statusCode).toBe(409);
  await app.close();
  expect(e.events().filter((x) => x.type === 'agent.hired' && x.payload.origin === 'demande')).toHaveLength(1);
  expect(e.ids).toEqual(['agt_nora', st.member!.id]);
  // Aucun accès sensible ni plafond relevé : les accès demandés restent une liste à valider.
  expect({ ...e.info(), ceiling: e.state.ceiling, rules: e.state.rules, budget: e.state.budget }).toEqual({ ...before, ceiling: before.ceiling });
  expect(e.state.rules).toEqual([]);
  expect(e.state.budget).toBeNull();
  expect(e.state.ceiling).toBe(0);
  // Nora accueille Emma à son poste, dans un vrai échange.
  await run(4, 30000);
  const welcome = e.events().find((x) => x.type === 'aside.started')!;
  expect(welcome.agentId).toBe('agt_nora');
  expect(welcome.type === 'aside.started' && welcome.payload.with).toEqual([st.member!.id]);
  expect(e.events().some((x) => x.type === 'message.said' && x.agentId === st.member!.id)).toBe(true);
});

it('Ayoub modifie la fiche, demande une révision ou refuse ; seule la version affichée compte', async () => {
  const { e, run, calls } = setup(founding([hire, { ...hire, name: 'Lucas', role: 'Contenu', mission: 'Prépare les posts.' }]));
  await run();
  const [emma, lucas] = e.events().filter((x): x is BureauEvent & { type: 'approval.requested' } => x.type === 'approval.requested' && !!x.payload.staffing);
  // Modifier : la version d'Ayoub s'applique, pas celle de la direction.
  const mine = { ...emma!.payload.staffing!.member!, name: 'Emmanuelle', model: 'sonnet' as const };
  expect(() =>
    e.command({ type: 'reply', requestId: emma!.payload.requestId, text: 'modifie', version: 1, member: { ...mine, id: 'agt_autre' } }),
  ).toThrow();
  e.command({ type: 'reply', requestId: emma!.payload.requestId, text: 'modifie', version: 1, member: mine });
  expect(e.office.members[mine.id]).toMatchObject({ name: 'Emmanuelle', model: 'sonnet' });
  // Réviser : la direction retravaille la même demande, qui revient en version 2.
  e.command({ type: 'reply', requestId: lucas!.payload.requestId, text: 'revise', version: 1, comment: 'Plutôt Sonnet, et une mission de deux semaines.' });
  // L'accueil d'Emmanuelle passe d'abord, puis la direction révise la demande.
  await run(10, 30000);
  expect(calls.some((c) => c.turn === 'staff' && c.prompt.includes('Plutôt Sonnet'))).toBe(true);
  const v2 = staffingRequest(e);
  expect(v2.payload.staffing).toMatchObject({ staffingId: lucas!.payload.staffing!.staffingId, version: 2 });
  expect(() => e.command({ type: 'reply', requestId: v2.payload.requestId, text: 'accepte', version: 1 })).toThrow();
  // Refuser : la demande est close, personne n'arrive.
  e.command({ type: 'reply', requestId: v2.payload.requestId, text: 'refuse', version: 2 });
  expect(e.ids).toHaveLength(2);
  expect(Object.values(e.office.requests).some((r) => r.eventId === v2.id)).toBe(false);
});

it('un employé signale un besoin ; seule la direction soumet une demande', async () => {
  const members = suggestTeam({ type: 'boutique', stage: 'existant' });
  let leadPrompt = '';
  const { e, run } = setup(
    (c) => {
      if (c.turn === 'plan') {
        if (c.agent.lead) leadPrompt = c.prompt;
        return { ...speech, agenda: ['Point'], convene: true, order: members.slice(1).map((m) => m.id), solo: null };
      }
      if (c.turn === 'conclude') return { ...speech, summary: 'Synthèse', close: [], method: null, budget, decisions: [], staffing: null };
      // Un employé tente une demande : elle est ignorée, son besoin remonte.
      return { ...speech, team_need: 'Le service client déborde, il faudrait un renfort.', staffing: [hire] };
    },
    members,
    'pret',
  );
  await run(40, 15000);
  expect(e.events().some((x) => x.type === 'approval.requested' && !!x.payload.staffing)).toBe(false);
  expect(e.state.needs.some((n) => n.includes('besoin d’équipe'))).toBe(true);
  e.command({ type: 'priorities' });
  await run(3, 15000);
  expect(leadPrompt).toContain('besoin d’équipe');
});

it('la direction ne modifie ni ne fait partir personne sans validation ; une mission finit à son terme', async () => {
  const members = suggestTeam({ type: 'boutique', stage: 'existant' });
  const ines = members.find((m) => m.name === 'Inès')!.id;
  const samir = members.find((m) => m.name === 'Samir')!.id;
  const change: Proposal = { ...hire, kind: 'modification', agent: samir, name: null, role: 'Contenu', mission: 'Prépare les posts.', model: 'opus', temporary: false, until: null };
  const leave: Proposal = { ...hire, kind: 'depart', agent: ines, name: null, role: null, mission: null, model: null, temporary: false, until: null, takeover: samir };
  const { e, run, setNow } = setup(
    (c) =>
      c.turn === 'plan'
        ? { ...speech, agenda: ['Équipe'], convene: true, order: [samir], solo: null }
        : c.turn === 'conclude'
          ? { ...speech, summary: 'Équipe', close: [], method: null, budget, decisions: [], staffing: [change, leave] }
          : c.turn === 'work'
          ? { draft: 'Brouillon', ask_shareholder: null, contact: null }
          : speech,
    members,
    'pret',
  );
  await run(30, 15000);
  const requests = e.events().filter((x): x is BureauEvent & { type: 'approval.requested' } => x.type === 'approval.requested' && !!x.payload.staffing);
  expect(requests).toHaveLength(2);
  // Sans réponse d'Ayoub, rien ne change.
  expect(e.office.members[samir]!.role).toBe('Marketing');
  expect(e.ids).toContain(ines);
  expect(e.events().some((x) => x.type === 'agent.updated' || x.type === 'agent.departed')).toBe(false);
  // La commande de fiche n'existe que pour Ayoub : la direction n'a aucun autre chemin.
  e.command({ type: 'reply', requestId: requests[1]!.payload.requestId, text: 'accepte', version: 1 });
  expect(e.ids).not.toContain(ines);
  expect(e.events().find((x) => x.type === 'agent.departed')).toMatchObject({ agentId: ines, payload: { to: samir } });
  // Une mission temporaire acceptée s'arrête seule le lendemain de son terme.
  const hireReq = { ...hire, until: '2026-03-03' };
  // Même chemin qu'une proposition de la direction en réunion.
  e.change(() => e['propose']([hireReq]));
  const emma = staffingRequest(e);
  e.command({ type: 'reply', requestId: emma.payload.requestId, text: 'accepte', version: 1 });
  const emmaId = emma.payload.staffing!.member!.id;
  expect(e.ids).toContain(emmaId);
  setNow(Date.parse('2026-03-04T10:00:00+01:00'));
  await run(2);
  expect(e.ids).not.toContain(emmaId);
  expect(e.events().findLast((x) => x.type === 'agent.departed')?.agentId).toBe(emmaId);
});

it('changer le modèle d’un employé s’applique à sa prochaine prise de parole', async () => {
  const members = suggestTeam({ type: 'boutique', stage: 'existant' });
  const lila = members.find((m) => m.name === 'Lila')!;
  const { e, run, calls } = setup(
    (c) =>
      c.turn === 'plan'
        ? { ...speech, agenda: ['Point'], convene: true, order: [lila.id, lila.id], solo: null }
        : c.turn === 'conclude'
          ? { ...speech, summary: 'Synthèse', close: [], method: null, budget, decisions: [] }
          : speech,
    members,
    'pret',
  );
  await run(12, 15000);
  const first = calls.find((c) => c.agent.id === lila.id)!;
  expect(first.agent.model).toBe('sonnet');
  e.command({ type: 'member', member: { ...lila, model: 'opus' } });
  // « Parler à… » : sa prochaine prise de parole passe par le nouveau modèle.
  e.command({ type: 'say', mode: 'a', to: lila.id, text: 'Lila, un mot sur la gamme ?' });
  await run(10, 15000);
  expect(calls.filter((c) => c.agent.id === lila.id).at(-1)!.agent.model).toBe('opus');
});

it('le bilan du recrutement arrive à sa date, mesures du serveur à l’appui', async () => {
  const { e, run, calls, setNow } = setup(founding());
  await run();
  const req = staffingRequest(e);
  e.command({ type: 'reply', requestId: req.payload.requestId, text: 'accepte', version: 1 });
  setNow(Date.parse('2026-03-04T11:00:00+01:00'));
  await run(8, 30000);
  const review = calls.find((c) => c.turn === 'staff' && c.prompt.includes('Bilan du recrutement'));
  expect(review?.prompt).toMatch(/tokens consommés/);
  expect(e.events().some((x) => x.type === 'action.done' && x.payload.title.startsWith('Bilan du recrutement'))).toBe(true);
});
