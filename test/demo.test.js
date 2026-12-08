import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { restore, reconcile } from '../src/game.js';

test('демо-сохранение содержит развитую сеть и сходящийся журнал', async () => {
  const raw = await readFile(new URL('../demo/save.json', import.meta.url), 'utf8');
  const state = restore(raw);
  const check = reconcile(state);
  assert.equal(state.stage, 3);
  assert.equal(state.stores.length, 3);
  assert.ok(state.operations.length > 300);
  assert.ok(state.operations.some(operation => operation.type === 'purchase' && operation.source === 'auto'));
  assert.ok(state.operations.some(operation => operation.type === 'withdrawal'));
  assert.ok(state.adaptationHistory.length > 0);
  assert.equal(check.cashDifference, 0);
  assert.equal(check.personalDifference, 0);
  assert.equal(state.personal, 2500);
});
