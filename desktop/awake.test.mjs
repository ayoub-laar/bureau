import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { GRACE, keepAwake } from './awake.mjs';

function mac() {
  const held = new Set();
  let ids = 0;
  const m = { time: 0, on: true, held, monitor: Object.assign(new EventEmitter(), { onBatteryPower: false }) };
  const blocker = {
    start(type) {
      assert.equal(type, 'prevent-app-suspension', 'l’écran doit pouvoir s’éteindre');
      held.add(++ids);
      return ids;
    },
    stop: (id) => held.delete(id),
  };
  m.awake = keepAwake({ blocker, monitor: m.monitor, enabled: () => m.on, now: () => m.time });
  return m;
}

test('le Mac reste éveillé pendant le travail, puis peut dormir', () => {
  const m = mac();
  m.awake.team(false);
  assert.equal(m.held.size, 0);
  for (let i = 0; i < 3; i++) m.awake.team(true);
  assert.equal(m.held.size, 1, 'un seul blocage à la fois');
  m.time = GRACE - 1;
  m.awake.team(false);
  assert.equal(m.held.size, 1, 'une pause entre deux tours ne l’endort pas');
  m.time = GRACE;
  m.awake.apply();
  assert.equal(m.held.size, 0, 'même si le moteur ne répond plus');
});

test('sur batterie ou réglage coupé, il dort comme d’habitude', () => {
  const m = mac();
  m.awake.team(true);
  m.monitor.onBatteryPower = true;
  m.monitor.emit('on-battery');
  assert.equal(m.held.size, 0);
  m.monitor.onBatteryPower = false;
  m.monitor.emit('on-ac');
  assert.equal(m.held.size, 1);
  m.on = false;
  m.awake.apply();
  assert.equal(m.held.size, 0);
});
