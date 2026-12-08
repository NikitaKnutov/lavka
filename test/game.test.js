import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, getStore, getProduct, purchase, sell, withdraw,
  configureAutomation, simulateDay, simulateDays, getTotals, reconcile,
  expansionStatus, expand, resetAdaptation, serialize, restore,
} from '../src/game.js';

const product = state => getProduct(state.stores[0], 'bread');

test('стартовый капитал и запас сверяются с первой операцией', () => {
  const state = createInitialState();
  const check = reconcile(state);
  assert.equal(check.actualCash, 18000);
  assert.equal(check.expectedCash, 18000);
  assert.equal(check.cashDifference, 0);
  assert.equal(check.personalDifference, 0);
  assert.equal(state.operations[0].items.length, 6);
  assert.equal(state.operations[0].items[0].stockAfter, 24);
});

test('поставка увеличивает запас и уменьшает деньги', () => {
  const state = createInitialState();
  const stock = product(state).stock;
  const result = purchase(state, 's1', 'bread', 10);
  assert.equal(result.ok, true);
  assert.equal(product(state).stock, stock + 10);
  assert.equal(state.cash, 17650);
  assert.equal(result.operation.expense, 350);
  assert.equal(result.operation.cashDelta, -350);
  assert.equal(result.operation.items[0].stockBefore, stock);
  assert.equal(result.operation.items[0].stockAfter, stock + 10);
  assert.equal(reconcile(state).cashDifference, 0);
});

test('продажа уменьшает запас и увеличивает деньги', () => {
  const state = createInitialState();
  const stock = product(state).stock;
  const result = sell(state, 's1', 'bread', 3);
  assert.equal(result.ok, true);
  assert.equal(product(state).stock, stock - 3);
  assert.equal(state.cash, 18165);
  assert.equal(result.operation.revenue, 165);
  assert.equal(getTotals(state.operations).profit, 165);
  assert.equal(reconcile(state).cashDifference, 0);
});

test('недостаток денег отклоняет заказ без скрытых изменений', () => {
  const state = createInitialState();
  const before = serialize(state);
  const result = purchase(state, 's1', 'cheese', 1000);
  assert.equal(result.ok, false);
  assert.match(result.error, /Нужно/);
  assert.equal(serialize(state), before);
});

test('нельзя продать больше остатка', () => {
  const state = createInitialState();
  const before = serialize(state);
  const result = sell(state, 's1', 'bread', 1000);
  assert.equal(result.ok, false);
  assert.match(result.error, /На остатке/);
  assert.equal(serialize(state), before);
});

test('личный вывод не входит в расходы и результат', () => {
  const state = createInitialState();
  sell(state, 's1', 'bread', 2);
  const profit = getTotals(state.operations).profit;
  const result = withdraw(state, 1000);
  assert.equal(result.ok, true);
  assert.equal(state.cash, 17110);
  assert.equal(state.personal, 1000);
  assert.equal(getTotals(state.operations).expenses, 0);
  assert.equal(getTotals(state.operations).profit, profit);
  assert.equal(reconcile(state).cashDifference, 0);
  assert.equal(reconcile(state).personalDifference, 0);
});

test('правило проверяет пороги до изменения состояния', () => {
  const state = createInitialState();
  const before = serialize(state);
  const result = configureAutomation(state, 's1', true, [{ productId: 'bread', min: 20, target: 10 }]);
  assert.equal(result.ok, false);
  assert.equal(serialize(state), before);
});

test('автозакупка срабатывает после продаж и видна в журнале', () => {
  const state = createInitialState();
  product(state).stock = 1;
  const summary = simulateDay(state, () => 0.5);
  const automatic = state.operations.filter(operation => operation.type === 'purchase' && operation.source === 'auto' && operation.items[0].productId === 'bread');
  assert.equal(automatic.length, 1);
  assert.equal(product(state).stock, 30);
  assert.ok(summary.autoOrders >= 1);
  assert.equal(automatic[0].note.includes('низкого остатка'), true);
  assert.equal(reconcile(state).cashDifference, 0);
});

test('адаптация меняет будущий спрос и объясняет источник данных', () => {
  const state = createInitialState();
  for (let day = 0; day < 7; day += 1) simulateDay(state, () => 0.95);
  const adapt = state.adaptation.s1.bread;
  assert.ok(adapt.multiplier > 1);
  assert.ok(adapt.average > 0);
  assert.equal(adapt.samples, 7);
  assert.ok(state.adaptationHistory.some(item => item.productId === 'bread' && item.average > 0));
});

test('сброс адаптации сохраняет все проведённые операции', () => {
  const state = createInitialState();
  simulateDays(state, 3, () => 0.9);
  const operationsBefore = structuredClone(state.operations);
  resetAdaptation(state);
  assert.equal(state.adaptation.s1.bread.multiplier, 1);
  assert.equal(state.adaptation.s1.bread.samples, 0);
  assert.deepEqual(state.operations.slice(0, operationsBefore.length), operationsBefore);
  assert.equal(state.operations.at(-1).type, 'adaptation');
  assert.equal(reconcile(state).cashDifference, 0);
});

test('генерация 30 дней создаёт большой сходящийся журнал', () => {
  const state = createInitialState();
  const summary = simulateDays(state, 30, () => 0.5);
  assert.equal(summary.days, 30);
  assert.ok(state.operations.length > 200);
  assert.equal(state.day, 31);
  assert.equal(reconcile(state).cashDifference, 0);
  assert.equal(reconcile(state).personalDifference, 0);
});

test('расширение списывает деньги и открывает отдельный магазин', () => {
  const state = createInitialState();
  for (let day = 0; day < 15 && !expansionStatus(state).available; day += 1) simulateDay(state, () => 0.5);
  assert.equal(expansionStatus(state).available, true);
  const cash = state.cash;
  const result = expand(state);
  assert.equal(result.ok, true);
  assert.equal(state.stage, 2);
  assert.equal(state.stores.length, 2);
  assert.equal(state.cash, cash - 20000);
  assert.equal(result.operation.expense, 20000);
  assert.equal(result.store.products.every(item => item.stock === 0), true);
  assert.equal(reconcile(state).cashDifference, 0);
});

test('сохранение восстанавливается без потери операций и адаптации', () => {
  const state = createInitialState();
  simulateDay(state, () => 0.5);
  withdraw(state, 100);
  const restored = restore(serialize(state));
  assert.deepEqual(restored, state);
  assert.equal(reconcile(restored).cashDifference, 0);
});
