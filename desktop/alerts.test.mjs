import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notices } from './alerts.mjs';
test('une sonnerie et un seul rappel, y compris au réveil', () => {
  const now = Date.parse('2026-03-10T12:00:00+01:00');
  const sent = { requests: {} },
    items = [{ id: 'one' }];
  assert.deepEqual(notices(items, sent, now), [{ sound: true, reminder: false }]);
  assert.deepEqual(notices(items, sent, now + 1799999), []);
  assert.deepEqual(notices(items, sent, now + 1800000), [{ sound: true, reminder: true }]);
  assert.deepEqual(notices(items, sent, now + 3600000), []);
});
test('la nuit les demandes attendent le résumé, après réponse le résumé reste silencieux', () => {
  const now = Date.parse('2026-03-10T22:00:00+01:00');
  const sent = { requests: {} },
    items = [{ id: 'one' }];
  assert.deepEqual(notices(items, sent, now), []);
  assert.deepEqual(notices(items, sent, now + 36000000), [{ sound: true, morning: true }]);
  assert.deepEqual(notices(items, sent, now + 36000001), []);
  assert.deepEqual(notices([], sent, now + 36000000 + 86400000), [{ sound: false, morning: true }]);
});
