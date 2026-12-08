import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  createInitialState, getProduct, purchase, sell, configureAutomation,
  simulateDays, simulateDay, expansionStatus, expand, withdraw,
  reconcile, serialize,
} from '../src/game.js';

let seed = 20261208;
function random() {
  seed += 0x6D2B79F5;
  let value = seed;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
}

const state = createInitialState();
assert.equal(purchase(state, 's1', 'bread', 10).ok, true);
assert.equal(sell(state, 's1', 'bread', 2).ok, true);
const store = state.stores[0];
const rules = store.products.map(product => ({
  productId: product.id,
  min: product.id === 'bread' ? 40 : product.min,
  target: product.id === 'bread' ? 50 : product.target,
}));
assert.equal(configureAutomation(state, 's1', true, rules).ok, true);
simulateDays(state, 7, random);

for (let day = 0; day < 40 && !expansionStatus(state).available; day += 1) simulateDay(state, random);
assert.equal(expand(state).ok, true);
simulateDays(state, 12, random);

for (let day = 0; day < 45 && !expansionStatus(state).available; day += 1) simulateDay(state, random);
assert.equal(expand(state).ok, true);
simulateDays(state, 18, random);
assert.equal(withdraw(state, 2500).ok, true);

state.operations.forEach((operation, index) => {
  operation.createdAt = new Date(Date.UTC(2026, 0, 1, 9) + index * 60000).toISOString();
});

const check = reconcile(state);
assert.equal(state.stage, 3);
assert.equal(state.stores.length, 3);
assert.equal(check.cashDifference, 0);
assert.equal(check.personalDifference, 0);
assert.ok(state.operations.length > 300);
assert.ok(state.operations.some(operation => operation.source === 'auto'));
assert.ok(state.adaptationHistory.length > 0);
assert.ok(getProduct(state.stores[0], 'bread').stock > 0);

await mkdir(new URL('../demo/', import.meta.url), { recursive: true });
await writeFile(new URL('../demo/save.json', import.meta.url), `${JSON.stringify(state, null, 2)}\n`);
console.log(JSON.stringify({
  day: state.day,
  stores: state.stores.length,
  operations: state.operations.length,
  cash: state.cash,
  personal: state.personal,
  revenue: check.revenue,
  difference: check.cashDifference,
}, null, 2));
