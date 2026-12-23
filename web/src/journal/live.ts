import { CompanySchema, parseEvent } from '@bureau/shared';
import { player } from './player.ts';
import { switchCompany, syncJournalUi, useJournal } from './store.ts';

/**
 * Le direct : un WebSocket vers le serveur, avec reprise depuis le dernier événement reçu.
 * Après une coupure, les événements manqués arrivent d'un coup et la scène se recale sur
 * l'état actuel par un fondu court.
 */
interface Clock {
  at: number;
  rate: number;
}
type ServerMessage =
  | { type: 'hello'; reset: boolean; runId: string; company: unknown; events: unknown[]; clock: Clock }
  | { type: 'events'; runId: string; company?: unknown; events: unknown[]; clock: Clock }
  | { type: 'clock'; runId: string; clock: Clock };

export function connectLive(companyId: string) {
  let ws: WebSocket | null = null;
  let retry = 0;
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const open = () => {
    if (closed) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${proto}://${location.host}/api/live?company=${encodeURIComponent(companyId)}`);
    ws = socket;
    socket.onopen = () => {
      retry = 0;
      socket.send(JSON.stringify({ type: 'subscribe', runId: player.runId, afterSeq: player.lastSeq }));
    };
    socket.onmessage = (m) => {
      try {
        handle(JSON.parse(String(m.data)) as ServerMessage);
      } catch (err) {
        console.error('Journal illisible', err);
      }
    };
    socket.onclose = (event) => {
      if (closed) return;
      if (event.code === 1008 && companyId !== 'demo') {
        switchCompany('demo');
        return;
      }
      useJournal.setState({ status: player.loaded ? 'offline' : 'connecting' });
      timer = setTimeout(open, Math.min(8000, 400 * 2 ** retry++));
    };
  };

  const handle = (msg: ServerMessage) => {
    if (closed) return;
    if (msg.type === 'hello') {
      const events = msg.events.map(parseEvent);
      if (msg.reset || !player.loaded || msg.runId !== player.runId) {
        player.load(CompanySchema.parse(msg.company), events, msg.clock, msg.runId);
      } else {
        player.company = CompanySchema.parse(msg.company);
        const missed = player.append(events);
        player.setClock(msg.clock.at, msg.clock.rate);
        if (missed > 0) player.resync();
      }
      useJournal.setState({ status: 'online' });
      syncJournalUi(true);
      return;
    }
    if (msg.runId !== player.runId) return;
    player.setClock(msg.clock.at, msg.clock.rate);
    if (msg.type === 'events') {
      if (msg.company) player.company = CompanySchema.parse(msg.company);
      player.append(msg.events.map(parseEvent));
    }
  };

  open();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    ws?.close();
  };
}

/** DÉMO : recommencer la journée, ou l'afficher déjà terminée ; test de charge à 8 agents. */
export async function restartDemo(opts: { mode: 'live' | 'complete'; extras?: boolean }) {
  await fetch('/api/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(opts) });
}
