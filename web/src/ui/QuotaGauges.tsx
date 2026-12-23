import type { QuotaState } from '@bureau/shared';
import { useJournal } from '../journal/store.ts';

/**
 * Quotas des abonnements, comme dans Claude et ChatGPT : la session de 5 h et la semaine,
 * chacune avec son heure de remise à zéro. Les valeurs viennent du journal (événements
 * `quota.updated`) : en replay, elles sont celles de l'instant rejoué.
 * En mode Claude, seules ses mesures sont affichées. Les deux séries de démo restent fictives.
 */
interface Gauge {
  label: string;
  short: string;
  percent: number | null;
  resetsAt: Date | null;
}

const fmtTime = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const fmtDay = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const dayKey = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short' });

function resetLabel(g: Gauge, now: number) {
  if (!g.resetsAt) return '';
  const sameDay = dayKey.format(g.resetsAt) === dayKey.format(new Date(now));
  return sameDay ? `réinit. à ${fmtTime.format(g.resetsAt)}` : `réinit. ${fmtDay.format(g.resetsAt)}`;
}

function gaugesOf(q: QuotaState | undefined): Gauge[] {
  return [
    { label: 'Session (5 h)', short: '5 h', percent: q ? q.session : null, resetsAt: q?.sessionResetsAt ? new Date(q.sessionResetsAt) : null },
    { label: 'Semaine', short: 'Sem.', percent: q ? q.week : null, resetsAt: q?.weekResetsAt ? new Date(q.weekResetsAt) : null },
  ];
}

export function QuotaGauges() {
  const quotas = useJournal((s) => s.state?.quotas);
  const t = useJournal((s) => s.t);
  const demo = useJournal((s) => s.company?.demo ?? true);
  // Une company réelle montre la jauge ChatGPT dès qu'un employé GPT y travaille.
  const gpt = useJournal((s) => !!s.state && (Object.values(s.state.agents).some((a) => a.provider === 'gpt') || !!s.state.quotas.gpt));
  const subs = [
    { id: 'claude' as const, name: 'Claude', gauges: gaugesOf(quotas?.claude) },
    { id: 'gpt' as const, name: 'ChatGPT', gauges: gaugesOf(quotas?.gpt) },
  ].filter((s) => demo || s.id === 'claude' || gpt);
  const title = subs
    .flatMap((sub) => sub.gauges.map((g) => `${sub.name}, ${g.label.toLowerCase()} : ${g.percent === null ? 'inconnu' : `${g.percent} % utilisés`}, ${resetLabel(g, t)}`))
    .join('\n');
  return (
    <div className="quota" title={`${title}${demo ? '\nDémo : valeurs fictives du journal de démonstration.' : ''}`} aria-label={demo ? 'Quotas Claude et ChatGPT · Démo' : subs.length > 1 ? 'Quotas Claude et ChatGPT' : 'Quota Claude'}>
      {subs.map((sub) => (
        <div key={sub.id} className="quota-sub" data-provider={sub.id}>
          <span className="quota-name">{sub.name}</span>
          <div className="quota-gauges">
            {sub.gauges.map((g) => {
              const p = g.percent ?? 0;
              return (
                <div key={g.label} className={`gauge ${p >= 90 ? 'bad' : p >= 70 ? 'warn' : ''}`}>
                  <div className="gauge-head">
                    <span className="gauge-label">
                      <span className="long">{g.label}</span>
                      <span className="short">{g.short}</span>
                    </span>
                    <span className="gauge-value">{g.percent === null ? '—' : `${g.percent} %`}</span>
                  </div>
                  <div className="gauge-bar">
                    <span style={{ width: `${p}%` }} />
                  </div>
                  <span className="gauge-reset">{resetLabel(g, t)}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {demo && <span className="quota-demo">Démo</span>}
    </div>
  );
}
