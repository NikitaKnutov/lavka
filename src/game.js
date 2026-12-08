export const STORAGE_KEY = 'lavka-business-v1';
export const PAGE_SIZE = 20;

export const PRODUCT_CATALOG = [
  { id: 'bread', name: 'Хлеб ремесленный', category: 'Выпечка', unit: 'шт.', cost: 35, price: 55, baseDemand: 12 },
  { id: 'milk', name: 'Молоко фермерское', category: 'Молочные', unit: 'шт.', cost: 52, price: 78, baseDemand: 10 },
  { id: 'apples', name: 'Яблоки сезонные', category: 'Овощи и фрукты', unit: 'кг', cost: 60, price: 95, baseDemand: 8 },
  { id: 'cheese', name: 'Сыр выдержанный', category: 'Молочные', unit: 'уп.', cost: 180, price: 260, baseDemand: 5 },
  { id: 'tea', name: 'Чай листовой', category: 'Напитки', unit: 'уп.', cost: 95, price: 145, baseDemand: 6 },
  { id: 'chocolate', name: 'Шоколад горький', category: 'Сладости', unit: 'шт.', cost: 70, price: 110, baseDemand: 7 },
];

export const STAGES = {
  1: { name: 'Ларёк', nextName: 'Магазин', cost: 20000, revenue: 15000, description: 'Вторая точка на Ленина, больше покупателей и отдельные правила автозакупки.' },
  2: { name: 'Магазин', nextName: 'Торговая сеть', cost: 60000, revenue: 60000, description: 'Третья точка у вокзала, оптовая скидка 7% и сетевой обзор показателей.' },
  3: { name: 'Торговая сеть' },
};

const money = value => Math.round((value + Number.EPSILON) * 100) / 100;
const clamp = (min, max, value) => Math.min(max, Math.max(min, value));
const copy = value => JSON.parse(JSON.stringify(value));

function productsFor(storeIndex = 0) {
  return PRODUCT_CATALOG.map(product => ({
    ...product,
    stock: [24, 20, 18, 10, 12, 12][PRODUCT_CATALOG.indexOf(product)],
    min: 10,
    target: 30,
  }));
}

function initialAdaptation(storeId) {
  return Object.fromEntries(PRODUCT_CATALOG.map(product => [product.id, {
    multiplier: 1,
    average: 0,
    samples: 0,
    previous: 1,
  }]));
}

export function createStore(id, name, kind, day, demandFactor = 1, overhead = 500) {
  return { id, name, kind, openedDay: day, demandFactor, overhead, auto: true, products: productsFor() };
}

export function createInitialState() {
  const store = createStore('s1', 'Ларёк у парка', 'Ларёк', 1, 1, 500);
  const state = {
    version: 1,
    day: 1,
    stage: 1,
    cash: 0,
    personal: 0,
    nextOperation: 1,
    nextStore: 2,
    stores: [store],
    operations: [],
    adaptation: { s1: initialAdaptation('s1') },
    adaptationHistory: [],
    lastDay: null,
  };
  record(state, {
    type: 'opening', storeId: 's1', source: 'system',
    items: store.products.map(product => ({ productId: product.id, qty: product.stock, stockBefore: 0, stockAfter: product.stock })),
    cashAfter: 18000,
    note: 'Стартовый капитал и начальный товарный запас',
  });
  state.cash = 18000;
  return state;
}

export function getStore(state, storeId) {
  return state.stores.find(store => store.id === storeId);
}

export function getProduct(store, productId) {
  return store?.products.find(product => product.id === productId);
}

function operationItems(store, items = []) {
  return items.map(item => {
    const product = getProduct(store, item.productId);
    return {
      productId: product.id,
      name: product.name,
      unit: product.unit,
      qty: item.qty || 0,
      unitPrice: item.unitPrice ?? product.price,
      amount: money(item.amount || 0),
      stockBefore: item.stockBefore ?? product.stock,
      stockAfter: item.stockAfter ?? product.stock,
    };
  });
}

function record(state, data) {
  const store = getStore(state, data.storeId);
  const cashBefore = data.cashBefore ?? state.cash;
  const cashAfter = data.cashAfter ?? state.cash;
  const operation = {
    id: `OP-${String(state.nextOperation++).padStart(6, '0')}`,
    day: data.day ?? state.day,
    createdAt: new Date().toISOString(),
    storeId: data.storeId,
    storeName: store?.name || 'Все магазины',
    type: data.type,
    source: data.source || 'manual',
    items: operationItems(store, data.items),
    revenue: money(data.revenue || 0),
    expense: money(data.expense || 0),
    cashBefore: money(cashBefore),
    cashAfter: money(cashAfter),
    cashDelta: money(cashAfter - cashBefore),
    missed: data.missed || 0,
    note: data.note || '',
  };
  state.operations.push(operation);
  return operation;
}

export function purchase(state, storeId, productId, quantity, source = 'manual') {
  const store = getStore(state, storeId);
  const product = getProduct(store, productId);
  const qty = Number(quantity);
  if (!store || !product) return { ok: false, error: 'Магазин или товар не найден.' };
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'Введите целое количество больше нуля.' };
  const discount = state.stage === 3 ? 0.93 : 1;
  const total = money(product.cost * qty * discount);
  if (total > state.cash) {
    return { ok: false, error: `Нужно ${total.toLocaleString('ru-RU')} ₽, доступно ${state.cash.toLocaleString('ru-RU')} ₽. Заказ не проведён.` };
  }
  const before = product.stock;
  const cashBefore = state.cash;
  product.stock += qty;
  state.cash = money(state.cash - total);
  const operation = record(state, {
    type: 'purchase', storeId, source,
    items: [{ productId, qty, unitPrice: money(product.cost * discount), amount: total, stockBefore: before, stockAfter: product.stock }],
    expense: total, cashBefore, cashAfter: state.cash,
    note: `${source === 'auto' ? 'Автозакупка по правилу низкого остатка' : 'Поставка от поставщика'}${discount < 1 ? ' · оптовая скидка 7%' : ''}`,
  });
  return { ok: true, operation };
}

export function sell(state, storeId, productId, quantity, options = {}) {
  const store = getStore(state, storeId);
  const product = getProduct(store, productId);
  const qty = Number(quantity);
  if (!store || !product) return { ok: false, error: 'Магазин или товар не найден.' };
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'Введите целое количество больше нуля.' };
  if (qty > product.stock) return { ok: false, error: `На остатке только ${product.stock} ${product.unit}. Продажа не проведена.` };
  const before = product.stock;
  const cashBefore = state.cash;
  const total = money(product.price * qty);
  product.stock -= qty;
  state.cash = money(state.cash + total);
  const operation = record(state, {
    type: 'sale', storeId, source: options.source || 'manual',
    items: [{ productId, qty, unitPrice: product.price, amount: total, stockBefore: before, stockAfter: product.stock }],
    revenue: total, cashBefore, cashAfter: state.cash,
    missed: options.missed || 0,
    note: options.source === 'simulation' ? `Продажа покупателю · спрос ${qty + (options.missed || 0)} ${product.unit}` : 'Ручная продажа',
  });
  return { ok: true, operation };
}

export function withdraw(state, amount) {
  const value = money(Number(amount));
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: 'Введите сумму больше нуля.' };
  if (value > state.cash) return { ok: false, error: 'Нельзя забрать больше, чем есть на счёте бизнеса.' };
  const storeId = state.stores[0].id;
  const cashBefore = state.cash;
  state.cash = money(state.cash - value);
  state.personal = money(state.personal + value);
  const operation = record(state, {
    type: 'withdrawal', storeId, cashBefore, cashAfter: state.cash,
    note: 'Перевод в личные деньги игрока · не является расходом бизнеса',
  });
  return { ok: true, operation };
}

function runAutomation(state, store) {
  let count = 0;
  if (!store.auto) return count;
  for (const product of store.products) {
    if (product.stock >= product.min) continue;
    const result = purchase(state, store.id, product.id, Math.max(0, product.target - product.stock), 'auto');
    if (result.ok) count += 1;
    else record(state, {
      type: 'auto_skip', storeId: store.id, source: 'auto',
      items: [{ productId: product.id, qty: 0 }],
      note: `Автозакупка не выполнена: ${result.error}`,
    });
  }
  return count;
}

export function configureAutomation(state, storeId, enabled, rules) {
  const store = getStore(state, storeId);
  if (!store) return { ok: false, error: 'Магазин не найден.' };
  for (const rule of rules) {
    const min = Number(rule.min);
    const target = Number(rule.target);
    if (!Number.isInteger(min) || !Number.isInteger(target) || min < 0 || target <= 0 || target < min) {
      return { ok: false, error: 'Для каждого товара: 0 ≤ минимум ≤ целевой запас, целые числа.' };
    }
  }
  store.auto = Boolean(enabled);
  for (const rule of rules) {
    const product = getProduct(store, rule.productId);
    if (product) {
      product.min = Number(rule.min);
      product.target = Number(rule.target);
    }
  }
  record(state, {
    type: 'settings', storeId, source: 'manual',
    items: store.products.map(product => ({ productId: product.id, qty: 0 })),
    note: `Автозакупка ${store.auto ? 'включена' : 'выключена'} · изменены пороги остатков`,
  });
  const orders = store.auto ? runAutomation(state, store) : 0;
  return { ok: true, orders };
}

function payOverhead(state, store) {
  const amount = money(Math.min(state.cash, store.overhead));
  if (amount <= 0) {
    record(state, { type: 'expense_skip', storeId: store.id, source: 'system', note: 'Аренда не списана: на счёте нет денег' });
    return 0;
  }
  const cashBefore = state.cash;
  state.cash = money(state.cash - amount);
  record(state, {
    type: 'expense', storeId: store.id, source: 'system', expense: amount, cashBefore, cashAfter: state.cash,
    note: amount < store.overhead ? `Частичная оплата аренды и зарплаты · тариф ${store.overhead} ₽` : 'Аренда, коммунальные услуги и зарплата за день',
  });
  return amount;
}

function adaptStore(state, store, day) {
  const firstDay = Math.max(1, day - 6);
  const days = day - firstDay + 1;
  for (const product of store.products) {
    const related = state.operations.filter(operation => operation.storeId === store.id && operation.day >= firstDay && operation.day <= day && ['sale', 'stockout'].includes(operation.type) && operation.items.some(item => item.productId === product.id));
    const sold = related.reduce((sum, operation) => sum + operation.items.filter(item => item.productId === product.id).reduce((inner, item) => inner + item.qty, 0), 0);
    const missed = related.reduce((sum, operation) => sum + operation.missed, 0);
    const average = money((sold + missed) / days);
    const baseline = product.baseDemand * store.demandFactor;
    const target = clamp(0.7, 1.5, average / baseline);
    const current = state.adaptation[store.id][product.id];
    const before = current.multiplier;
    const multiplier = money(before * 0.65 + target * 0.35);
    current.multiplier = multiplier;
    current.average = average;
    current.samples += 1;
    current.previous = before;
    if (Math.abs(multiplier - before) >= 0.005) {
      state.adaptationHistory.push({
        day, storeId: store.id, productId: product.id, before, after: multiplier,
        average, baseline: money(baseline), samples: current.samples,
      });
    }
  }
}

export function simulateDay(state, random = Math.random) {
  const day = state.day;
  const summary = { day, revenue: 0, expenses: 0, sales: 0, customers: 0, missed: 0, autoOrders: 0 };
  for (const store of state.stores) {
    for (const product of store.products) {
      const adaptation = state.adaptation[store.id][product.id];
      const wave = 0.82 + random() * 0.36;
      const demand = Math.max(0, Math.round(product.baseDemand * store.demandFactor * adaptation.multiplier * wave));
      const available = Math.min(demand, product.stock);
      const missed = demand - available;
      summary.customers += demand;
      summary.missed += missed;
      if (available > 0) {
        const result = sell(state, store.id, product.id, available, { source: 'simulation', missed });
        summary.revenue = money(summary.revenue + result.operation.revenue);
        summary.sales += 1;
      } else if (missed > 0) {
        record(state, {
          type: 'stockout', storeId: store.id, source: 'simulation', missed,
          items: [{ productId: product.id, qty: 0 }],
          note: `Товар закончился · упущен спрос ${missed} ${product.unit}`,
        });
      }
    }
    summary.autoOrders += runAutomation(state, store);
    summary.expenses = money(summary.expenses + payOverhead(state, store));
  }
  for (const store of state.stores) adaptStore(state, store, day);
  const dayOperations = state.operations.filter(operation => operation.day === day);
  const totals = getTotals(dayOperations);
  summary.revenue = totals.revenue;
  summary.purchases = totals.purchases;
  summary.expenses = totals.expenses;
  summary.profit = totals.profit;
  state.lastDay = summary;
  state.day += 1;
  return summary;
}

export function simulateDays(state, count, random = Math.random) {
  const days = clamp(1, 30, Number.parseInt(count, 10) || 1);
  const summaries = [];
  for (let index = 0; index < days; index += 1) summaries.push(simulateDay(state, random));
  return {
    days,
    revenue: money(summaries.reduce((sum, day) => sum + day.revenue, 0)),
    expenses: money(summaries.reduce((sum, day) => sum + day.expenses, 0)),
    profit: money(summaries.reduce((sum, day) => sum + day.profit, 0)),
    customers: summaries.reduce((sum, day) => sum + day.customers, 0),
    missed: summaries.reduce((sum, day) => sum + day.missed, 0),
    autoOrders: summaries.reduce((sum, day) => sum + day.autoOrders, 0),
  };
}

export function getTotals(operations) {
  const sum = (type, field) => money(operations.filter(operation => !type || operation.type === type).reduce((total, operation) => total + (field ? operation[field] : operation.cashDelta), 0));
  const revenue = sum(null, 'revenue');
  const expenses = sum(null, 'expense');
  return {
    revenue,
    expenses,
    profit: money(revenue - expenses),
    purchases: sum('purchase', 'expense'),
    overhead: sum('expense', 'expense'),
    expansion: sum('expansion', 'expense'),
    withdrawals: money(operations.filter(operation => operation.type === 'withdrawal').reduce((total, operation) => total - operation.cashDelta, 0)),
    opening: sum('opening', 'cashDelta'),
    cashFlow: sum(null),
  };
}

export function reconcile(state) {
  const totals = getTotals(state.operations);
  return {
    ...totals,
    expectedCash: totals.cashFlow,
    actualCash: state.cash,
    cashDifference: money(state.cash - totals.cashFlow),
    expectedPersonal: totals.withdrawals,
    actualPersonal: state.personal,
    personalDifference: money(state.personal - totals.withdrawals),
  };
}

export function expansionStatus(state) {
  if (state.stage >= 3) return { available: false, complete: true, checks: [] };
  const config = STAGES[state.stage];
  const totals = getTotals(state.operations);
  const checks = [
    { label: `Выручка за всё время · ${config.revenue.toLocaleString('ru-RU')} ₽`, value: totals.revenue, required: config.revenue, ok: totals.revenue >= config.revenue },
    { label: `Свободные деньги · ${config.cost.toLocaleString('ru-RU')} ₽`, value: state.cash, required: config.cost, ok: state.cash >= config.cost },
  ];
  return { available: checks.every(check => check.ok), complete: false, config, checks };
}

export function expand(state) {
  const status = expansionStatus(state);
  if (status.complete) return { ok: false, error: 'Торговая сеть уже построена.' };
  if (!status.available) return { ok: false, error: 'Условия расширения пока не выполнены.' };
  const { config } = status;
  const id = `s${state.nextStore++}`;
  const isNetwork = state.stage === 2;
  const store = createStore(id, isNetwork ? 'Маркет у вокзала' : 'Магазин на Ленина', isNetwork ? 'Сетевой маркет' : 'Магазин', state.day, isNetwork ? 1.35 : 1.15, isNetwork ? 1300 : 900);
  for (const product of store.products) product.stock = 0;
  const cashBefore = state.cash;
  state.cash = money(state.cash - config.cost);
  state.stores.push(store);
  state.adaptation[id] = initialAdaptation(id);
  state.stage += 1;
  const operation = record(state, {
    type: 'expansion', storeId: id, source: 'manual', expense: config.cost, cashBefore, cashAfter: state.cash,
    items: store.products.map(product => ({ productId: product.id, qty: 0, stockBefore: 0, stockAfter: 0 })),
    note: `Открытие: ${store.name} · ${config.cost.toLocaleString('ru-RU')} ₽, включая оборудование и подготовку точки`,
  });
  return { ok: true, operation, store };
}

export function resetAdaptation(state) {
  for (const store of state.stores) {
    state.adaptation[store.id] = initialAdaptation(store.id);
    record(state, {
      type: 'adaptation', storeId: store.id, source: 'manual',
      items: store.products.map(product => ({ productId: product.id, qty: 0 })),
      note: 'Параметры спроса сброшены к ×1,00 · история операций сохранена',
    });
  }
  state.adaptationHistory = [];
}

export function inventoryValue(store) {
  return money(store.products.reduce((sum, product) => sum + product.stock * product.cost, 0));
}

export function serialize(state) {
  return JSON.stringify(state);
}

export function restore(raw) {
  const state = JSON.parse(raw);
  if (state?.version !== 1 || !Array.isArray(state.stores) || !Array.isArray(state.operations)) throw new Error('Unsupported save');
  return state;
}

export function snapshot(state) {
  return copy(state);
}
