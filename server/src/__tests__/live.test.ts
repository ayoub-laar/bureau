import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app.ts';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Companies } from '../companies.ts';
import { DemoEngine, loadDemoDay, shiftIso } from '../demo.ts';

interface Hello {
  type: 'hello';
  reset: boolean;
  runId: string;
  events: { seq: number }[];
  clock: { at: number; rate: number };
}

describe('le direct, par WebSocket', () => {
  const demo = new DemoEngine();
  let app: FastifyInstance;
  let url = '';

  beforeAll(async () => {
    demo.start({ mode: 'complete' });
    const provider = { check: async () => null, run: async () => null };
    const companies = new Companies({ dir: mkdtempSync(join(tmpdir(), 'bureau-')) + '/', demo, provider, archives: false });
    app = await buildApp(companies, { logLevel: 'silent' });
    await app.listen({ host: '127.0.0.1', port: 0 });
    url = `ws://127.0.0.1:${(app.server.address() as AddressInfo).port}/api/live`;
  });
  afterAll(async () => {
    demo.stop();
    await app.close();
  });

  /** S'abonne et renvoie le premier message (« hello »), puis ferme. */
  function subscribe(runId: string | null, afterSeq: number) {
    return new Promise<Hello>((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.onopen = () => ws.send(JSON.stringify({ type: 'subscribe', runId, afterSeq }));
      ws.onmessage = (m) => {
        const msg = JSON.parse(String(m.data)) as Hello;
        if (msg.type !== 'hello') return;
        ws.close();
        resolve(msg);
      };
      ws.onerror = () => reject(new Error('WebSocket'));
    });
  }

  it('envoie tout le journal au premier abonnement', async () => {
    const hello = await subscribe(null, 0);
    expect(hello.reset).toBe(true);
    expect(hello.events.length).toBe(demo.info().total);
    expect(hello.clock.rate).toBe(1);
  });

  it('après une coupure, reprend depuis le dernier événement reçu', async () => {
    const first = await subscribe(null, 0);
    const again = await subscribe(first.runId, 100);
    expect(again.reset).toBe(false);
    expect(again.events.length).toBe(first.events.length - 100);
    expect(again.events.every((e) => e.seq > 100)).toBe(true);
  });

  it('une journée relancée repart de zéro chez tous les clients', async () => {
    const before = await subscribe(null, 0);
    demo.start({ mode: 'complete' });
    const after = await subscribe(before.runId, before.events.length);
    expect(after.runId).not.toBe(before.runId);
    expect(after.reset).toBe(true);
    expect(after.events.length).toBe(demo.info().total);
  });
});

describe('la journée de démonstration', () => {
  it('se joue en direct accéléré, au rythme du replay', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    try {
      const demo = new DemoEngine();
      demo.start({ mode: 'live' });
      const total = demo.info().total;
      const early = demo.events().length;
      expect(early).toBeLessThan(5);
      vi.advanceTimersByTime(60000);
      const minute = demo.events().length;
      expect(minute).toBeGreaterThan(early);
      expect(minute).toBeLessThan(total);
      vi.advanceTimersByTime(40 * 60000);
      expect(demo.events().length).toBe(total);
      demo.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('se recale sur aujourd’hui, à la même heure de Paris (heure d’été comprise)', () => {
    const { events } = loadDemoDay(false, '2027-07-02');
    const day = events.find((e) => e.type === 'day.started')!;
    expect(day.dayId).toBe('2027-07-02');
    expect(day.at).toBe('2027-07-02T09:00:00+02:00');
    expect(shiftIso('2026-12-17T13:20:00+01:00', 1)).toBe('2026-12-18T13:20:00+01:00');
  });
});
