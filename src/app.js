import {
  STORAGE_KEY, PAGE_SIZE, STAGES, PRODUCT_CATALOG,
  createInitialState, getStore, getProduct, purchase, sell, withdraw,
  configureAutomation, simulateDay, simulateDays, getTotals, reconcile,
  expansionStatus, expand, resetAdaptation, inventoryValue, serialize, restore,
} from './game.js';

const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  box: '<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="M4 7v10l8 4 8-4V7M12 11v10"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6m-6 4h6"/>',
  store: '<path d="M4 10v10h16V10M3 4h18l-2 6H5L3 4Zm5 16v-6h6v6M8 4v6m8-6v6"/>',
  pulse: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4 2.2c-1 .6-1.5 1-1.5 2.3m0 3h.01"/>',
  wallet: '<path d="M4 6h14a2 2 0 0 1 2 2v11H4a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h12"/><path d="M15 11h7v5h-7a2 2 0 0 1 0-5Z"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  coins: '<circle cx="12" cy="12" r="9"/><path d="M15 8.5c-.7-.5-1.6-.8-2.7-.8-1.5 0-2.8.8-2.8 2s1 1.8 2.8 2.2c1.8.4 2.7 1 2.7 2.3s-1.2 2.1-2.8 2.1c-1.2 0-2.3-.4-3.1-1M12 5.8v12.4"/>',
  chart: '<path d="M4 20V10m6 10V4m6 16v-7m4 7H2"/>',
  bag: '<path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  truck: '<path d="M3 5h11v12H3V5Zm11 5h4l3 4v3h-7v-7Z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 13.5v-3l-2-.7a7 7 0 0 0-.7-1.7l.9-1.9-2.1-2.1-1.9.9a7 7 0 0 0-1.7-.7L10.5 2h-3l-.7 2a7 7 0 0 0-1.7.7l-1.9-.9-2.1 2.1.9 1.9a7 7 0 0 0-.7 1.7l-2 .7v3l2 .7a7 7 0 0 0 .7 1.7l-.9 1.9 2.1 2.1 1.9-.9a7 7 0 0 0 1.7.7l.7 2h3l.7-2a7 7 0 0 0 1.7-.7l1.9.9 2.1-2.1-.9-1.9a7 7 0 0 0 .7-1.7l2-.7Z" transform="translate(3) scale(.75)"/>',
  trend: '<path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
};

const typeLabels = {
  opening: 'Старт бизнеса', purchase: 'Закупка', sale: 'Продажа', withdrawal: 'Личный вывод',
  expense: 'Расходы за день', expansion: 'Расширение', settings: 'Настройка правила',
  stockout: 'Нет товара', auto_skip: 'Автозаказ отклонён', expense_skip: 'Расходы пропущены', adaptation: 'Сброс адаптации',
};
const typeIcons = { opening: 'store', purchase: 'truck', sale: 'bag', withdrawal: 'wallet', expense: 'receipt', expansion: 'store', settings: 'settings', stockout: 'box', auto_skip: 'info', expense_skip: 'info', adaptation: 'pulse' };
const validPages = ['overview', 'products', 'operations', 'stores', 'adaptation'];
const ui = {
  page: validPages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview',
  storeId: 's1',
  operationFilters: { q: '', store: 'all', type: 'all', from: '', to: '', page: 1 },
  productFilters: { q: '', category: 'all', stock: 'all' },
};

const view = document.querySelector('#view');
const modal = document.querySelector('#modal');
const modalContent = document.querySelector('#modalContent');
const demoMode = new URLSearchParams(location.search).get('demo') === '1';
const storageKey = demoMode ? 'lavka-business-demo-v1' : STORAGE_KEY;
let loadWarning = '';
let state;
try {
  const params = new URLSearchParams(location.search);
  const saved = localStorage.getItem(storageKey);
  if (demoMode && (!saved || params.get('fresh') === '1')) {
    const response = await fetch('/demo/save.json');
    if (!response.ok) throw new Error('Demo unavailable');
    state = restore(await response.text());
    localStorage.setItem(storageKey, serialize(state));
    params.delete('fresh');
    const cleanUrl = new URL(location.href);
    cleanUrl.search = params.toString();
    history.replaceState(null, '', cleanUrl);
  } else {
    state = saved ? restore(saved) : createInitialState();
  }
} catch {
  state = createInitialState();
  loadWarning = demoMode ? 'Демо-данные не загрузились. Создана новая игра.' : 'Сохранение было повреждено. Создана новая игра.';
}
if (!getStore(state, ui.storeId)) ui.storeId = state.stores[0].id;

const money = value => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(value || 0)} ₽`;
const number = value => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value || 0);
const signed = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${money(Math.abs(value))}`;
const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.info}</svg>`;
const selectedStore = () => getStore(state, ui.storeId) || state.stores[0];
const adaptationFor = (storeId, productId) => state.adaptation[storeId][productId];
const operationsForStore = storeId => state.operations.filter(operation => operation.storeId === storeId);
const percent = multiplier => `${multiplier >= 1 ? '+' : '−'}${number(Math.abs((multiplier - 1) * 100))}%`;

function save() {
  localStorage.setItem(storageKey, serialize(state));
}

function toast(message, error = false) {
  const element = document.createElement('div');
  element.className = `toast${error ? ' error' : ''}`;
  element.textContent = message;
  document.querySelector('#toasts').append(element);
  setTimeout(() => element.remove(), 4500);
}

function commit(result, successMessage) {
  if (!result.ok) {
    toast(result.error, true);
    return false;
  }
  save();
  render();
  if (successMessage) toast(successMessage);
  return true;
}

function closeModal() {
  modal.close();
}

function openModal(content, wide = false) {
  modal.style.width = wide ? 'min(780px, calc(100vw - 28px))' : '';
  modalContent.innerHTML = content;
  if (!modal.open) modal.showModal();
}

function modalHeader(title, subtitle = '') {
  return `<div class="modal-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button class="modal-close" data-action="close" aria-label="Закрыть">×</button></div>`;
}

function pageHeading(eyebrow, title, subtitle, actions = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="page-subtitle">${subtitle}</p></div>${actions ? `<div class="heading-actions">${actions}</div>` : ''}</div>`;
}

function operationTable(operations, full = false) {
  if (!operations.length) return '<div class="empty-state"><strong>Операций пока нет</strong>Измените фильтры или проведите первую продажу.</div>';
  return `<div class="table-wrap"><table><thead><tr><th>Операция</th><th>День</th>${full ? '<th>Магазин</th><th>Товары</th>' : '<th>Магазин</th>'}<th>Выручка</th><th>Расход</th><th>Деньги после</th><th></th></tr></thead><tbody>${operations.map(operation => {
    const units = operation.items.reduce((sum, item) => sum + item.qty, 0);
    return `<tr><td><div class="cell-title"><span class="type-icon ${operation.type}">${icon(typeIcons[operation.type])}</span><span><strong>${typeLabels[operation.type] || operation.type}${operation.source === 'auto' ? '<span class="auto-tag">АВТО</span>' : ''}</strong><small>${operation.id}</small></span></div></td><td>${operation.day}</td><td>${escapeHtml(operation.storeName)}</td>${full ? `<td>${units ? `${number(units)} ед.` : '—'}</td>` : ''}<td class="positive">${operation.revenue ? `+${money(operation.revenue)}` : '—'}</td><td class="${operation.expense ? 'negative' : ''}">${operation.expense ? `−${money(operation.expense)}` : '—'}</td><td><strong>${money(operation.cashAfter)}</strong></td><td><button class="row-action" data-action="operation" data-id="${operation.id}">Детали</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
}

function storeScene(store) {
  const lastDay = state.day - 1;
  const demand = state.operations.filter(operation => operation.day === lastDay && operation.storeId === store.id && ['sale', 'stockout'].includes(operation.type)).reduce((sum, operation) => sum + operation.items.reduce((inner, item) => inner + item.qty, 0) + operation.missed, 0);
  const stock = store.products.reduce((sum, product) => sum + product.stock, 0);
  const lowStock = store.products.filter(product => product.stock < product.min).length;
  return `<div class="card scene-card"><div class="scene-header"><div class="scene-heading-main"><span class="open-pill">Открыто</span><h2>${store.name}</h2><p>${state.lastDay ? `${number(demand)} покупателей за прошлый день` : 'Первые покупатели уже в пути'}</p></div><div class="scene-stock ${lowStock ? 'warning' : ''}"><strong>${lowStock}</strong><span>низкие<br>остатки</span></div></div><div class="store-scene"><div class="scene-sun"></div><div class="scene-cloud"></div><div class="scene-cloud second"></div><div class="building"><div class="building-roof"></div><div class="shop-sign">${store.kind === 'Ларёк' ? 'ЛАВКА' : 'ЛАВКА · МАРКЕТ'}</div><div class="awning">${'<span></span>'.repeat(8)}</div><div class="shop-window"><span class="shelf one"></span><span class="shelf two"></span><div class="goods">${'<i></i>'.repeat(6)}</div><div class="goods">${'<i></i>'.repeat(5)}</div></div><div class="shop-door"></div></div><div class="plant"></div><span class="sale-float">+55 ₽</span><span class="sale-float second">+110 ₽</span><div class="person one"><div class="person-head"></div><div class="person-body"></div><div class="person-legs"></div></div><div class="person two"><div class="person-head"></div><div class="person-body"></div><div class="person-legs"></div></div><div class="person three"><div class="person-head"></div><div class="person-body"></div><div class="person-legs"></div></div></div><div class="scene-footer"><span><i class="footer-dot"></i>${number(stock)} единиц на полках</span><span>${icon('settings')}${store.auto ? 'Автозакупка включена' : 'Автозакупка выключена'}</span></div></div>`;
}

function growthCard() {
  const status = expansionStatus(state);
  const action = status.complete ? '<button class="button button-secondary" data-page="stores">Все точки</button>' : `<button class="button button-dark button-small" data-action="expand">Условия роста ${icon('arrow')}</button>`;
  const steps = [1, 2, 3].map((stage, index) => `${index ? '<span class="growth-line"></span>' : ''}<div class="growth-step ${state.stage > stage ? 'done' : state.stage === stage ? 'current' : ''}"><span>${state.stage > stage ? '✓' : stage}</span>${STAGES[stage].name}</div>`).join('');
  return `<section class="card growth-card"><div class="growth-top"><div><h2>${status.complete ? 'Торговая сеть построена' : `Следующий шаг: ${status.config.nextName}`}</h2><p>${status.complete ? 'Три точки работают как единый бизнес. На закупках действует оптовая скидка 7%.' : status.config.description}</p></div>${action}</div><div class="growth-steps">${steps}</div>${!status.complete ? `<div class="growth-requirements">${status.checks.map(check => `<span class="requirement ${check.ok ? 'ok' : ''}"><i>${check.ok ? '✓' : '·'}</i>${check.label} · сейчас ${money(check.value)}</span>`).join('')}</div>` : ''}</section>`;
}

function adaptationMini(store) {
  return `<section class="card adapt-mini"><div class="card-header"><h2>Живой спрос</h2><button class="text-link" data-page="adaptation">Как это работает →</button></div>${store.products.slice(0, 4).map(product => {
    const adapt = adaptationFor(store.id, product.id);
    return `<div class="adapt-row"><div class="adapt-row-top"><span>${product.name}</span><strong class="${adapt.multiplier >= 1 ? 'positive' : 'negative'}">×${number(adapt.multiplier)}</strong></div><div class="meter"><div class="meter-fill" style="width:${adapt.multiplier / 1.5 * 100}%"></div></div></div>`;
  }).join('')}<p class="adapt-note">Коэффициент меняется после каждого игрового дня по продажам и упущенному спросу за 7 дней.</p></section>`;
}

function revenueChart() {
  const lastDay = Math.max(1, state.day - 1);
  const firstDay = Math.max(1, lastDay - 6);
  const days = Array.from({ length: lastDay - firstDay + 1 }, (_, index) => firstDay + index);
  const values = days.map(day => ({ day, revenue: state.operations.filter(operation => operation.day === day).reduce((sum, operation) => sum + operation.revenue, 0) }));
  const maximum = Math.max(...values.map(item => item.revenue), 1);
  const total = values.reduce((sum, item) => sum + item.revenue, 0);
  return `<div class="revenue-chart"><div class="chart-caption"><span>Выручка за 7 дней</span><strong>${money(total)}</strong></div><div class="chart-bars" role="img" aria-label="Выручка по дням: ${values.map(item => `день ${item.day}, ${money(item.revenue)}`).join('; ')}">${values.map((item, index) => `<div class="chart-day" title="День ${item.day}: ${money(item.revenue)}"><div class="chart-bar-track"><i class="${index === values.length - 1 ? 'current' : ''}" style="height:${Math.max(3, item.revenue / maximum * 100)}%"></i></div><small>Д${item.day}</small></div>`).join('')}</div></div>`;
}

function renderOverview() {
  const totals = getTotals(state.operations);
  const store = selectedStore();
  const last = state.lastDay;
  const recent = operationsForStore(store.id).slice(-6).reverse();
  return `${pageHeading(`День ${state.day} · ${STAGES[state.stage].name}`, state.day === 1 ? 'Ваше дело начинается' : 'Дело идёт в гору', 'Следите за полками, принимайте решения и выращивайте маленькую лавку в сеть.', `<button class="button button-secondary" data-action="simulate">${icon('chart')} Симуляция дней</button><button class="button button-dark" data-action="transact" data-type="purchase">${icon('truck')} Принять поставку</button>`)}
    <section class="kpi-grid">
      <div class="card kpi-card"><div class="kpi-top">Деньги бизнеса<span class="kpi-icon">${icon('wallet')}</span></div><strong class="kpi-value">${money(state.cash)}</strong><span class="kpi-note">Доступно для закупок и роста</span></div>
      <div class="card kpi-card"><div class="kpi-top">Забрано игроком<span class="kpi-icon peach">${icon('bag')}</span></div><strong class="kpi-value">${money(state.personal)}</strong><button class="text-link kpi-note" data-action="withdraw">Забрать часть прибыли →</button></div>
      <div class="card kpi-card"><div class="kpi-top">Выручка за всё время<span class="kpi-icon blue">${icon('chart')}</span></div><strong class="kpi-value">${money(totals.revenue)}</strong><span class="kpi-note">Только проведённые продажи</span></div>
      <div class="card kpi-card"><div class="kpi-top">Результат бизнеса<span class="kpi-icon">${icon('trend')}</span></div><strong class="kpi-value ${totals.profit < 0 ? 'negative' : ''}">${signed(totals.profit)}</strong><span class="kpi-note">Выручка минус все расходы</span></div>
    </section>
    <div class="dashboard-grid">${storeScene(store)}<section class="card pulse-card"><div class="card-header"><h2>Пульс дня</h2><small>${last ? `день ${last.day}` : 'ожидаем закрытия'}</small></div><div class="day-number"><strong>${last ? money(last.profit) : '—'}</strong><span>результат за день</span></div>${revenueChart()}<div class="pulse-stats"><div class="pulse-stat"><small>Выручка</small><strong class="positive">${last ? money(last.revenue) : '0 ₽'}</strong></div><div class="pulse-stat"><small>Расходы</small><strong>${last ? money(last.expenses) : '0 ₽'}</strong></div><div class="pulse-stat"><small>Спрос</small><strong>${last ? number(last.customers) : '0'}</strong></div><div class="pulse-stat"><small>Автозаказы</small><strong>${last ? number(last.autoOrders) : '0'}</strong></div></div><p class="activity-note">${last ? (last.missed ? `Не хватило товара для <strong>${last.missed} покупателей</strong>. Увеличьте целевой запас или проверьте автозакупки.` : '<strong>Все покупатели обслужены.</strong> Полки справились со спросом.') : 'Завершите день: покупатели придут, продажи и расходы появятся в журнале.'}</p></section></div>
    <div class="dashboard-grid">${growthCard()}${adaptationMini(store)}</div>
    <section class="card"><div class="card-header"><h2>Последние операции</h2><button class="text-link" data-page="operations">Весь журнал →</button></div>${operationTable(recent)}</section>`;
}

function productRows(store) {
  const { q, category, stock } = ui.productFilters;
  return store.products.filter(product => {
    const matchesText = `${product.name} ${product.category}`.toLowerCase().includes(q.toLowerCase());
    const matchesCategory = category === 'all' || product.category === category;
    const matchesStock = stock === 'all' || (stock === 'low' ? product.stock < product.min : product.stock >= product.min);
    return matchesText && matchesCategory && matchesStock;
  });
}

function renderProducts() {
  const store = selectedStore();
  const products = productRows(store);
  const categories = [...new Set(store.products.map(product => product.category))];
  const low = store.products.filter(product => product.stock < product.min).length;
  return `${pageHeading('Склад и автоматизация', 'Товары', `${store.name} · себестоимость запасов ${money(inventoryValue(store))}`, `<button class="button button-secondary" data-action="transact" data-type="sale">${icon('bag')} Провести продажу</button><button class="button button-primary" data-action="transact" data-type="purchase">${icon('plus')} Заказать товар</button>`)}
    <form class="card filter-panel" id="productFilters"><div class="filters"><div class="field grow"><label for="productQuery">Поиск товара</label><div class="search-wrap">${icon('search')}<input class="input" id="productQuery" name="q" value="${escapeHtml(ui.productFilters.q)}" placeholder="Название или категория"></div></div><div class="field"><label for="productCategory">Категория</label><select class="select" id="productCategory" name="category"><option value="all">Все категории</option>${categories.map(category => `<option ${ui.productFilters.category === category ? 'selected' : ''}>${category}</option>`).join('')}</select></div><div class="field"><label for="productStock">Остаток</label><select class="select" id="productStock" name="stock"><option value="all">Все товары</option><option value="low" ${ui.productFilters.stock === 'low' ? 'selected' : ''}>Ниже минимума (${low})</option><option value="ok" ${ui.productFilters.stock === 'ok' ? 'selected' : ''}>Достаточно</option></select></div><button class="button button-dark" type="submit">Показать</button></div></form>
    <section class="card"><div class="card-header"><h2>Остатки на складе</h2><small>${products.length} из ${store.products.length} товаров</small></div>${products.length ? `<div class="table-wrap"><table><thead><tr><th>Товар</th><th>Остаток</th><th>Закупка</th><th>Продажа</th><th>Маржа</th><th>Минимум</th><th>Спрос</th><th>Действия</th></tr></thead><tbody>${products.map(product => {
      const adapt = adaptationFor(store.id, product.id);
      return `<tr><td><div class="cell-title"><span class="product-icon">${product.name.slice(0, 2).toUpperCase()}</span><span><strong>${product.name}</strong><small>${product.category}</small></span></div></td><td><span class="${product.stock < product.min ? 'stock-low' : 'stock-ok'}">${product.stock} ${product.unit}</span></td><td>${money(product.cost)}</td><td><strong>${money(product.price)}</strong></td><td class="positive">+${money(product.price - product.cost)}</td><td>${product.min} ${product.unit}</td><td>×${number(adapt.multiplier)}</td><td><div class="inline-actions"><button class="button button-secondary button-small" data-action="transact" data-type="purchase" data-product="${product.id}">Закупка</button><button class="button button-quiet button-small" data-action="transact" data-type="sale" data-product="${product.id}">Продать</button></div></td></tr>`;
    }).join('')}</tbody></table></div>` : '<div class="empty-state"><strong>Ничего не найдено</strong>Попробуйте сбросить фильтры.</div>'}</section>
    <form class="card automation-card" id="automationForm"><div class="card-header"><div><h2>Автозакупка при низком остатке</h2><small>После продаж система закажет товар до целевого запаса</small></div><label class="switch"><input type="checkbox" name="enabled" ${store.auto ? 'checked' : ''}><span class="switch-track"></span>${store.auto ? 'Включена' : 'Выключена'}</label></div><div class="table-wrap"><table><thead><tr><th>Товар</th><th>Сейчас</th><th>Заказать, если меньше</th><th>Пополнить до</th><th>Размер возможного заказа</th></tr></thead><tbody>${store.products.map(product => `<tr><td>${product.name}</td><td>${product.stock} ${product.unit}</td><td><input class="rule-input" type="number" min="0" step="1" name="min-${product.id}" value="${product.min}" aria-label="Минимум: ${product.name}"> <span class="muted">${product.unit}</span></td><td><input class="rule-input" type="number" min="1" step="1" name="target-${product.id}" value="${product.target}" aria-label="Целевой запас: ${product.name}"> <span class="muted">${product.unit}</span></td><td>${product.stock < product.min ? `${product.target - product.stock} ${product.unit}` : 'Не требуется'}</td></tr>`).join('')}</tbody></table></div><div class="form-footer"><p>Заказ создаётся только при достаточном балансе. Каждый автозаказ виден в журнале с пометкой «АВТО».</p><button class="button button-dark" type="submit">Сохранить правило</button></div></form>`;
}

function filteredOperations() {
  const filters = ui.operationFilters;
  return state.operations.filter(operation => {
    const text = `${operation.id} ${operation.note} ${operation.storeName} ${operation.items.map(item => item.name).join(' ')}`.toLowerCase();
    return (!filters.q || text.includes(filters.q.toLowerCase()))
      && (filters.store === 'all' || operation.storeId === filters.store)
      && (filters.type === 'all' || operation.type === filters.type)
      && (!filters.from || operation.day >= Number(filters.from))
      && (!filters.to || operation.day <= Number(filters.to));
  }).reverse();
}

function renderOperations() {
  const filters = ui.operationFilters;
  const filtered = filteredOperations();
  const totals = getTotals(filtered);
  const check = reconcile(state);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  filters.page = Math.min(filters.page, pages);
  const pageItems = filtered.slice((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE);
  return `${pageHeading('Финансовый журнал', 'Операции', `${state.operations.length} записей · каждая хранит движение товаров и денег`, `<button class="button button-secondary" data-action="transact" data-type="sale">Новая продажа</button><button class="button button-primary" data-action="transact" data-type="purchase">Новая закупка</button>`)}
    <form class="card filter-panel" id="operationFilters"><div class="filters"><div class="field grow"><label for="operationQuery">Поиск</label><div class="search-wrap">${icon('search')}<input class="input" id="operationQuery" name="q" value="${escapeHtml(filters.q)}" placeholder="Товар, номер или комментарий"></div></div><div class="field"><label for="operationStore">Магазин</label><select class="select" id="operationStore" name="store"><option value="all">Все магазины</option>${state.stores.map(store => `<option value="${store.id}" ${filters.store === store.id ? 'selected' : ''}>${store.name}</option>`).join('')}</select></div><div class="field"><label for="operationType">Тип</label><select class="select" id="operationType" name="type"><option value="all">Все типы</option>${Object.entries(typeLabels).map(([value, label]) => `<option value="${value}" ${filters.type === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="field" style="min-width:90px"><label for="operationFrom">С дня</label><input class="input" id="operationFrom" name="from" type="number" min="1" value="${filters.from}"></div><div class="field" style="min-width:90px"><label for="operationTo">По день</label><input class="input" id="operationTo" name="to" type="number" min="1" value="${filters.to}"></div><button class="button button-dark" type="submit">Показать</button></div></form>
    <div class="summary-strip"><div class="summary-item"><small>Найдено операций</small><strong>${filtered.length}</strong></div><div class="summary-item"><small>Выручка в выборке</small><strong class="positive">${money(totals.revenue)}</strong></div><div class="summary-item"><small>Расходы в выборке</small><strong>${money(totals.expenses)}</strong></div><div class="summary-item"><small>Результат в выборке</small><strong class="${totals.profit < 0 ? 'negative' : ''}">${signed(totals.profit)}</strong></div></div>
    <section class="card">${operationTable(pageItems, true)}<div class="pagination"><span>${filtered.length ? `${(filters.page - 1) * PAGE_SIZE + 1}–${Math.min(filters.page * PAGE_SIZE, filtered.length)} из ${filtered.length}` : '0 записей'} · по ${PAGE_SIZE} на странице</span><div class="pagination-buttons"><button class="button button-secondary button-small" data-action="operations-page" data-direction="-1" ${filters.page <= 1 ? 'disabled' : ''}>Назад</button><button class="button button-secondary button-small" data-action="operations-page" data-direction="1" ${filters.page >= pages ? 'disabled' : ''}>Вперёд</button></div></div></section>
    <section class="card reconcile"><div class="card-header" style="padding:0 0 16px"><div><h2>Сверка итогов</h2><small>По всем операциям, независимо от фильтров</small></div><span class="type-badge sale">Сходится</span></div><div class="reconcile-grid"><div><div class="formula"><strong>Деньги бизнеса</strong><br>${money(check.opening)} старт + ${money(check.revenue)} выручка − ${money(check.purchases)} закупки − ${money(check.overhead)} аренда − ${money(check.expansion)} рост − ${money(check.withdrawals)} игроку = <strong>${money(check.expectedCash)}</strong></div><div class="reconcile-status">${icon('check')} На счёте ${money(check.actualCash)} · расхождение ${money(check.cashDifference)}</div></div><div><div class="formula"><strong>Результат за период</strong> = выручка − закупки − аренда и зарплата − расширение.<br>Личный вывод не уменьшает результат: это распределение денег, а не расход.</div><div class="reconcile-status">${icon('check')} У игрока ${money(check.actualPersonal)} · по журналу ${money(check.expectedPersonal)}</div></div></div></section>`;
}

function renderStores() {
  const status = expansionStatus(state);
  return `${pageHeading('Развитие бизнеса', state.stage === 3 ? 'Ваша торговая сеть' : 'Ваши торговые точки', `${state.stores.length} ${state.stores.length === 1 ? 'точка' : 'точки'} · единый денежный счёт бизнеса`, `<button class="button button-quiet" data-action="new-game">Начать заново</button>${!status.complete ? `<button class="button button-primary" data-action="expand">Открыть новую точку</button>` : ''}`)}
    <div class="store-grid">${state.stores.map(store => {
      const totals = getTotals(operationsForStore(store.id));
      const stock = store.products.reduce((sum, product) => sum + product.stock, 0);
      return `<article class="card store-card"><div class="store-card-visual"><span class="type-badge">${store.kind}</span><div class="store-mini-building"></div></div><div class="store-card-body"><h2>${store.name}</h2><p>Открыт на день ${store.openedDay} · спрос ×${number(store.demandFactor)}</p><div class="store-metrics"><div><small>Выручка</small><strong class="positive">${money(totals.revenue)}</strong></div><div><small>Расходы</small><strong>${money(totals.expenses)}</strong></div><div><small>Единиц на складе</small><strong>${stock}</strong></div><div><small>Стоимость запасов</small><strong>${money(inventoryValue(store))}</strong></div></div><button class="button button-secondary" style="width:100%" data-action="select-store" data-id="${store.id}">Управлять точкой</button></div></article>`;
    }).join('')}</div>
    ${!status.complete ? `<section class="card expansion-banner"><div><p class="eyebrow" style="color:#a9c1b6">Следующий этап</p><h2>${status.config.nextName}</h2><p>${status.config.description}<br>Стоимость открытия: ${money(status.config.cost)} · новая точка начинает с пустым складом.</p></div><button class="button button-primary" data-action="expand">Проверить условия ${icon('arrow')}</button></section>` : `<section class="card info-banner"><span>${icon('check')}</span><div><h3>Сеть работает в полном составе</h3><p>Открыты все три этапа. Для всех последующих ручных и автоматических закупок действует оптовая скидка 7%.</p></div></section>`}`;
}

function renderAdaptation() {
  const store = selectedStore();
  const adaptations = store.products.map(product => adaptationFor(store.id, product.id));
  const changed = adaptations.filter(adapt => Math.abs(adapt.multiplier - 1) >= 0.005).length;
  const history = [...state.adaptationHistory].reverse().slice(0, 8);
  return `${pageHeading('Обучение на данных', 'Адаптация спроса', `${store.name} · будущий спрос меняется, проведённые операции остаются неизменными`, `<button class="button button-danger" data-action="reset-adaptation">Сбросить параметры</button>`)}
    <div class="card info-banner"><span>${icon('info')}</span><div><h3>Что влияет на поведение</h3><p>После закрытия дня система считает проданные единицы и упущенный спрос за последние 7 дней. Среднее делится на исходный спрос, затем коэффициент сглаживается: <strong>65% прежнего значения + 35% нового наблюдения</strong>. Диапазон ограничен ×0,70–×1,50.</p></div></div>
    <div class="adaptation-stats"><div class="card parameter-card"><small>Начальный коэффициент</small><strong>×1,00</strong><p>Одинаков для каждого товара и магазина.</p></div><div class="card parameter-card"><small>Товаров с изменённым спросом</small><strong>${changed} из ${adaptations.length}</strong><p>Поведение меняется только после накопленных данных.</p></div><div class="card parameter-card"><small>Окно наблюдений</small><strong>7 дней</strong><p>Дневной вес нового расчёта — 35%.</p></div></div>
    <section class="card"><div class="card-header"><div><h2>Текущие параметры</h2><small>Средний спрос включает продажи и неудовлетворённый спрос</small></div><span class="type-badge">${store.name}</span></div><div class="table-wrap"><table><thead><tr><th>Товар</th><th>Исходный спрос / день</th><th>Наблюдаемый средний</th><th>Коэффициент</th><th>Изменение</th><th>Обновлений</th></tr></thead><tbody>${store.products.map(product => {
      const adapt = adaptationFor(store.id, product.id);
      return `<tr><td><strong>${product.name}</strong></td><td>${number(product.baseDemand * store.demandFactor)} ${product.unit}</td><td>${adapt.samples ? `${number(adapt.average)} ${product.unit}` : 'Нет данных'}</td><td><strong>×${number(adapt.multiplier)}</strong></td><td class="${adapt.multiplier >= 1 ? 'positive' : 'negative'}">${percent(adapt.multiplier)}</td><td>${adapt.samples}</td></tr>`;
    }).join('')}</tbody></table></div></section>
    <section class="card" style="margin-top:18px"><div class="card-header"><div><h2>Что изменило поведение</h2><small>Последние пересчёты коэффициентов</small></div></div>${history.length ? `<div class="history-list">${history.map(item => {
      const product = getProduct(getStore(state, item.storeId), item.productId);
      return `<div class="history-item"><span><strong>День ${item.day} · ${product.name}</strong><br><small>${getStore(state, item.storeId).name} · средний спрос ${number(item.average)} при базе ${number(item.baseline)}</small></span><strong class="${item.after >= item.before ? 'positive' : 'negative'}">×${number(item.before)} → ×${number(item.after)}</strong></div>`;
    }).join('')}</div>` : '<div class="empty-state"><strong>Данных пока недостаточно</strong>Завершите игровой день — здесь появится объяснение первого пересчёта.</div>'}</section>`;
}

function render() {
  document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
  document.querySelector('#stageLabel').textContent = `${demoMode ? 'Демо · ' : ''}${STAGES[state.stage].name}`;
  document.querySelector('#dayLabel').textContent = `День ${state.day}`;
  document.querySelector('#operationCount').textContent = state.operations.length;
  const storeSelect = document.querySelector('#globalStore');
  storeSelect.innerHTML = state.stores.map(store => `<option value="${store.id}" ${store.id === ui.storeId ? 'selected' : ''}>${store.name}</option>`).join('');
  document.querySelectorAll('.nav-item').forEach(button => { button.className = `nav-item${button.dataset.page === ui.page ? ' active' : ''}`; });
  const pages = { overview: renderOverview, products: renderProducts, operations: renderOperations, stores: renderStores, adaptation: renderAdaptation };
  view.innerHTML = pages[ui.page]();
  document.title = `${{ overview: 'Обзор', products: 'Товары', operations: 'Операции', stores: 'Магазины', adaptation: 'Адаптация спроса' }[ui.page]} — Лавка`;
}

function openTransaction(type, productId) {
  const store = selectedStore();
  const product = getProduct(store, productId) || store.products[0];
  const isPurchase = type === 'purchase';
  openModal(`${modalHeader(isPurchase ? 'Принять поставку' : 'Провести продажу', isPurchase ? 'Поставка сразу увеличит остаток и спишет деньги бизнеса.' : 'Продажа уменьшит остаток и пополнит счёт бизнеса.')}<form id="transactionForm"><div class="modal-body"><input type="hidden" name="type" value="${type}"><div class="form-grid"><div class="field full"><label for="transactionStore">Магазин</label><select class="select" id="transactionStore" name="storeId">${state.stores.map(item => `<option value="${item.id}" ${item.id === store.id ? 'selected' : ''}>${item.name}</option>`).join('')}</select></div><div class="field full"><label for="transactionProduct">Товар</label><select class="select" id="transactionProduct" name="productId">${PRODUCT_CATALOG.map(item => `<option value="${item.id}" ${item.id === product.id ? 'selected' : ''}>${item.name}</option>`).join('')}</select></div><div class="field full"><label for="transactionQuantity">Количество</label><input class="input" id="transactionQuantity" name="quantity" type="number" min="1" step="1" value="${isPurchase ? 10 : 1}" required><small class="muted" id="stockHint"></small></div></div><div class="total-preview"><span>${isPurchase ? 'К оплате поставщику' : 'Получу от покупателя'}</span><strong id="transactionTotal">0 ₽</strong></div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-action="close">Отмена</button><button class="button button-primary" type="submit">${isPurchase ? 'Принять поставку' : 'Провести продажу'}</button></div></form>`);
  const form = document.querySelector('#transactionForm');
  const update = () => {
    const data = new FormData(form);
    const currentStore = getStore(state, data.get('storeId'));
    const currentProduct = getProduct(currentStore, data.get('productId'));
    const quantity = Number(data.get('quantity')) || 0;
    const unitPrice = isPurchase ? currentProduct.cost * (state.stage === 3 ? 0.93 : 1) : currentProduct.price;
    document.querySelector('#transactionTotal').textContent = money(quantity * unitPrice);
    document.querySelector('#stockHint').textContent = isPurchase ? `Остаток: ${currentProduct.stock} ${currentProduct.unit} · после: ${currentProduct.stock + quantity} ${currentProduct.unit}${state.stage === 3 ? ' · скидка сети 7%' : ''}` : `Доступно: ${currentProduct.stock} ${currentProduct.unit} · цена ${money(currentProduct.price)}`;
  };
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();
}

function openWithdraw() {
  openModal(`${modalHeader('Забрать деньги игроку', 'Сумма перейдёт в личный капитал. Это не расход и не уменьшает результат бизнеса.')}<form id="withdrawForm"><div class="modal-body"><div class="field"><label for="withdrawAmount">Сумма · доступно ${money(state.cash)}</label><input class="input" id="withdrawAmount" name="amount" type="number" min="1" max="${state.cash}" step="1" value="${Math.max(1, Math.floor(state.cash * 0.1))}" required></div><div class="total-preview"><span>Личный капитал сейчас</span><strong>${money(state.personal)}</strong></div></div><div class="modal-footer"><button class="button button-secondary" type="button" data-action="close">Отмена</button><button class="button button-primary" type="submit">Забрать деньги</button></div></form>`);
}

function openSimulation() {
  openModal(`${modalHeader('Симуляция работы', 'Создайте поток реальных операций: продажи, автозакупки, расходы и пересчёт спроса за каждый день.')}<form id="simulationForm"><div class="modal-body"><div class="field"><label for="simulationDays">Количество игровых дней</label><select class="select" id="simulationDays" name="days"><option value="7">7 дней · первая неделя</option><option value="14">14 дней · две недели</option><option value="30">30 дней · большой набор данных</option></select></div><div class="total-preview"><span>Будет создано примерно</span><strong id="simulationEstimate">${7 * state.stores.length * 8} операций</strong></div><p class="detail-note">Симуляцию нельзя отменить отдельно, но каждая запись останется в журнале. Для чистого эксперимента можно начать новую игру.</p></div><div class="modal-footer"><button class="button button-secondary" type="button" data-action="close">Отмена</button><button class="button button-primary" type="submit">Запустить симуляцию</button></div></form>`);
  const select = document.querySelector('#simulationDays');
  select.addEventListener('change', () => { document.querySelector('#simulationEstimate').textContent = `${Number(select.value) * state.stores.length * 8} операций`; });
}

function showDayResult(summary) {
  openModal(`${modalHeader(summary.days ? `Симуляция: ${summary.days} дней` : `День ${summary.day} завершён`, 'Все изменения уже сохранены и доступны в журнале.')}<div class="modal-body"><div class="result-hero"><span class="result-check">${icon('check')}</span><h2 class="${summary.profit < 0 ? 'negative' : 'positive'}">${signed(summary.profit)}</h2><p>Результат: выручка минус закупки, аренда и зарплата</p></div><div class="result-grid"><div><small>Выручка</small><strong class="positive">+${money(summary.revenue)}</strong></div><div><small>Расходы</small><strong>−${money(summary.expenses)}</strong></div><div><small>Спрос покупателей</small><strong>${number(summary.customers)}</strong></div><div><small>Упущено из-за остатков</small><strong class="${summary.missed ? 'negative' : ''}">${number(summary.missed)}</strong></div><div><small>Автоматических заказов</small><strong>${summary.autoOrders}</strong></div><div><small>Текущий баланс</small><strong>${money(state.cash)}</strong></div></div></div><div class="modal-footer"><button class="button button-secondary" data-action="show-operations">Смотреть операции</button><button class="button button-primary" data-action="close">Продолжить</button></div>`);
}

function openExpansion() {
  const status = expansionStatus(state);
  if (status.complete) return;
  openModal(`${modalHeader(`Открыть: ${status.config.nextName}`, status.config.description)}<div class="modal-body"><div class="check-list">${status.checks.map(check => `<div class="check-row"><span>${check.label}</span><strong class="${check.ok ? 'positive' : 'negative'}">${money(check.value)} ${check.ok ? '✓' : '· ещё не хватает'}</strong></div>`).join('')}</div><p class="detail-note">Стоимость открытия спишется как расход на расширение. Новый магазин появится с пустым складом: перед продажами нужна закупка.</p></div><div class="modal-footer"><button class="button button-secondary" data-action="close">Позже</button><button class="button button-primary" data-action="confirm-expand" ${status.available ? '' : 'disabled'}>Открыть за ${money(status.config.cost)}</button></div>`);
}

function openOperation(id) {
  const operation = state.operations.find(item => item.id === id);
  if (!operation) return;
  openModal(`${modalHeader(typeLabels[operation.type] || operation.type, `${operation.id} · день ${operation.day} · ${operation.storeName}${operation.source === 'auto' ? ' · автоматически' : ''}`)}<div class="modal-body"><div class="operation-meta"><div><small>Выручка</small><strong class="positive">+${money(operation.revenue)}</strong></div><div><small>Расход</small><strong>−${money(operation.expense)}</strong></div><div><small>Изменение денег</small><strong>${signed(operation.cashDelta)}</strong></div></div>${operation.items.length ? `<div class="table-wrap"><table><thead><tr><th>Товар</th><th>Количество</th><th>Цена</th><th>Остаток до → после</th></tr></thead><tbody>${operation.items.map(item => `<tr><td>${item.name}</td><td>${item.qty} ${item.unit}</td><td>${['purchase', 'sale'].includes(operation.type) ? money(item.unitPrice) : '—'}</td><td>${item.stockBefore} → <strong>${item.stockAfter} ${item.unit}</strong></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-state">Операция не изменяет товарные остатки.</div>'}<div class="cash-change"><span><small class="muted">Деньги до</small><br><strong>${money(operation.cashBefore)}</strong></span>${icon('arrow')}<span><small class="muted">Деньги после</small><br><strong>${money(operation.cashAfter)}</strong></span></div><p class="detail-note">${escapeHtml(operation.note)}${operation.missed ? `<br>Упущенный спрос: ${operation.missed}.` : ''}</p></div><div class="modal-footer"><button class="button button-primary" data-action="close">Понятно</button></div>`, true);
}

function openHelp() {
  openModal(`${modalHeader('Как вырастить сеть', 'Короткий маршрут по основным системам игры.')}<div class="modal-body"><div class="help-steps"><div class="help-step"><span>1</span><div><h3>Закупайте и продавайте</h3><p>Примите поставку вручную, затем проведите продажу. В деталях операции видно остаток и деньги до и после.</p></div></div><div class="help-step"><span>2</span><div><h3>Закрывайте дни</h3><p>Покупатели придут сами. Автозакупка пополнит остатки ниже минимума, если хватит денег. Симуляция создаёт сразу 7–30 дней операций.</p></div></div><div class="help-step"><span>3</span><div><h3>Следите за спросом</h3><p>Продажи и упущенный спрос меняют коэффициенты будущих покупателей. Экран «Адаптация» объясняет каждый пересчёт.</p></div></div><div class="help-step"><span>4</span><div><h3>Расширяйтесь и сверяйте</h3><p>Накопите выручку и деньги для новых точек. Журнал с фильтрами сходится с балансом; личные деньги учитываются отдельно.</p></div></div></div><p class="detail-note">Прогресс автоматически сохраняется в localStorage этого браузера. Внешние сервисы и ключи не нужны.</p></div><div class="modal-footer"><button class="button button-primary" data-action="close">В магазин</button></div>`);
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.page) {
    location.hash = button.dataset.page;
    if (ui.page === button.dataset.page) render();
    return;
  }
  const action = button.dataset.action;
  if (action === 'close') closeModal();
  if (action === 'help') openHelp();
  if (action === 'withdraw') openWithdraw();
  if (action === 'simulate') openSimulation();
  if (action === 'expand') openExpansion();
  if (action === 'operation') openOperation(button.dataset.id);
  if (action === 'transact') openTransaction(button.dataset.type, button.dataset.product);
  if (action === 'next-day') {
    const summary = simulateDay(state);
    save();
    render();
    showDayResult(summary);
  }
  if (action === 'show-operations') {
    closeModal();
    location.hash = 'operations';
  }
  if (action === 'operations-page') {
    ui.operationFilters.page += Number(button.dataset.direction);
    render();
    view.scrollIntoView({ behavior: 'smooth' });
  }
  if (action === 'select-store') {
    ui.storeId = button.dataset.id;
    location.hash = 'products';
    render();
  }
  if (action === 'confirm-expand') {
    const result = expand(state);
    if (commit(result, result.ok ? `${result.store.name} открыт. Закажите товары для новой точки.` : '')) {
      ui.storeId = result.store.id;
      closeModal();
      render();
    }
  }
  if (action === 'reset-adaptation' && confirm('Сбросить все коэффициенты спроса к ×1,00? История операций сохранится.')) {
    resetAdaptation(state);
    save();
    render();
    toast('Спрос сброшен к исходным параметрам. Операции не изменились.');
  }
  if (action === 'new-game' && confirm('Начать новую игру? Текущий прогресс и журнал будут удалены.')) {
    state = createInitialState();
    ui.storeId = 's1';
    ui.operationFilters = { q: '', store: 'all', type: 'all', from: '', to: '', page: 1 };
    save();
    location.hash = 'overview';
    render();
    toast('Новая лавка открыта.');
  }
});

document.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  if (form.id === 'productFilters') {
    ui.productFilters = { q: data.get('q').trim(), category: data.get('category'), stock: data.get('stock') };
    render();
  }
  if (form.id === 'operationFilters') {
    ui.operationFilters = { q: data.get('q').trim(), store: data.get('store'), type: data.get('type'), from: data.get('from'), to: data.get('to'), page: 1 };
    render();
  }
  if (form.id === 'transactionForm') {
    const storeId = data.get('storeId');
    const productId = data.get('productId');
    const type = data.get('type');
    const result = type === 'purchase' ? purchase(state, storeId, productId, Number(data.get('quantity'))) : sell(state, storeId, productId, Number(data.get('quantity')));
    if (result.ok) {
      ui.storeId = storeId;
      closeModal();
      commit(result, `${type === 'purchase' ? 'Поставка принята' : 'Продажа проведена'} · ${money(Math.abs(result.operation.cashDelta))}. Баланс: ${money(state.cash)}.`);
    } else commit(result);
  }
  if (form.id === 'withdrawForm') {
    const result = withdraw(state, Number(data.get('amount')));
    if (result.ok) closeModal();
    commit(result, result.ok ? `У игрока теперь ${money(state.personal)}. На счёте бизнеса ${money(state.cash)}.` : '');
  }
  if (form.id === 'automationForm') {
    const rules = selectedStore().products.map(product => ({ productId: product.id, min: Number(data.get(`min-${product.id}`)), target: Number(data.get(`target-${product.id}`)) }));
    const result = configureAutomation(state, selectedStore().id, data.has('enabled'), rules);
    commit(result, result.ok ? `Правило сохранено.${result.orders ? ` Сразу создано автозаказов: ${result.orders}.` : ' Новых заказов не потребовалось.'}` : '');
  }
  if (form.id === 'simulationForm') {
    const summary = simulateDays(state, Number(data.get('days')));
    save();
    render();
    showDayResult(summary);
  }
});

document.querySelector('#globalStore').addEventListener('change', event => {
  ui.storeId = event.target.value;
  render();
});

window.addEventListener('hashchange', () => {
  const page = location.hash.slice(1);
  ui.page = validPages.includes(page) ? page : 'overview';
  render();
});

modal.addEventListener('click', event => {
  if (event.target === modal) closeModal();
});

render();
if (loadWarning) toast(loadWarning, true);
