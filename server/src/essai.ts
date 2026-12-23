import type { Call, Provider } from './provider.ts';

/**
 * ESSAI SANS MODÈLE — pour les captures et les vérifications de l'interface. Les réponses sont
 * écrites d'avance et commencent par « [Essai] ». Ne sert qu'avec un dossier de données à part
 * (`BUREAU_DATA`), jamais sur le journal réel.
 */
export class Essai implements Provider {
  async check() {
    return null;
  }
  async checkFoundation() {
    return 'Le serveur d’essai fonctionne sans IA. La création guidée est indisponible.';
  }
  async run(c: Call) {
    if (c.turn === 'found') throw new Error('auth');
    await new Promise((r) => setTimeout(r, 2500));
    c.usage({ model: c.agent.model, effort: c.effort, input: 0, output: 0, usd: null, context: c.prompt.length, interrupted: false });
    const speech = { text: `[Essai] ${c.agent.name} donne son avis.`, mood: 'content', to: [], proposal: null, ask_shareholder: null };
    const budget = { amount: 0, days: 14, allocation: '[Essai] Organique', assumptions: 'Aucune', expected: 'Aucun', stop: '14 jours', access: [] };
    const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    // Analyse initiale d'une direction seule : un premier poste proposé, pour voir le parcours de validation.
    const staffing = c.prompt.includes('Analyse initiale')
      ? [
          {
            kind: 'embauche',
            agent: null,
            revises: null,
            need: '[Essai] Les messages clients attendent. La direction ne peut pas y répondre en plus de la stratégie.',
            name: 'Emma',
            role: 'Service client',
            mission: '[Essai] Répond aux clientes en moins de deux heures.',
            model: 'haiku',
            temperament: 'patiente',
            temporary: true,
            until: day(14),
            expected: '[Essai] Réponse en moins de deux heures',
            measure: 'Délai de première réponse',
            review: day(3),
            access: ['Messagerie de la boutique, en écriture'],
            quota: '[Essai] Haiku, une dizaine de tours par jour',
            spend: 0,
            takeover: null,
          },
        ]
      : [];
    if (c.turn === 'plan')
      return {
        ...speech,
        agenda: ['[Essai] Démarrage'],
        convene: false,
        order: [],
        // Une tâche pour la direction : on voit le travail à son poste, et le navigateur s'il existe.
        solo: {
          summary: '[Essai] Organisation proposée.',
          close: [],
          method: null,
          budget,
          decisions: [{ text: '[Essai] Repérer des lanternes en ligne', owner: c.agent.id, due: 'demain', success: 'Trois pistes', kind: 'redaction' }],
          staffing,
        },
      };
    if (c.turn === 'staff') return { note: '[Essai] Bilan.', staffing: [] };
    if (c.turn === 'admin') return { note: '[Essai] Note administrative : aucune vente prouvée, aucune échéance dans les quinze jours.', alerts: [] };
    if (c.turn === 'conclude') return { ...speech, summary: '[Essai] Synthèse', close: [], method: null, budget, decisions: [] };
    if (c.turn === 'work') {
      // Un service branché se voit aussi en essai : une lecture, puis une question soumise à Ayoub.
      const read = c.tools?.find((t) => t.name === 'deepwiki_read_wiki_structure');
      const ask = c.tools?.find((t) => t.name === 'deepwiki_ask_wiki_question');
      if (read) await read.run({ repoName: 'Belluxx/sharp-search' });
      if (ask) await ask.run({ repoName: 'Belluxx/sharp-search', question: 'Comment fonctionne la recherche ?' });
      if (read || ask) return { draft: '[Essai] Brouillon', ask_shareholder: null, contact: null };
      // Le navigateur se voit aussi en essai : une page publique fixe, ouverte par la passerelle.
      const open = c.tools?.find((t) => t.name === 'navigateur_ouvrir');
      if (open) {
        await open.run({ url: 'https://fr.wikipedia.org/wiki/Fanous' });
        // Le temps de voir la page sur l'écran du poste.
        await new Promise((r) => setTimeout(r, 8000));
      }
      return { draft: '[Essai] Brouillon', ask_shareholder: null, contact: null };
    }
    return speech;
  }
}
