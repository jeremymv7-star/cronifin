/* Cronifin 2.1 — pagos, recurrencias mensuales, categorías y agenda */
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

/* Glass Blur modal lifecycle: native dialog keeps the background inert while transitions run. */
function openDialogSmooth(dialog) {
  if (!dialog || dialog.open) return;
  dialog.classList.remove('is-closing');
  dialog.classList.add('is-entering');
  dialog.showModal();
  requestAnimationFrame(() => dialog.classList.remove('is-entering'));
}
function closeDialogSmooth(dialog, afterClose, durationOverride = 200) {
  if (!dialog) { afterClose?.(); return; }
  if (!dialog.open) { afterClose?.(); return; }
  if (dialog.classList.contains('is-closing')) return;
  dialog.classList.add('is-closing');
  const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : durationOverride;
  window.setTimeout(() => {
    if (dialog.open) dialog.close();
    dialog.classList.remove('is-entering', 'is-closing');
    afterClose?.();
  }, duration);
}

/* Shared Element Transition: usa IDs estables de registros/fechas y una capa
   temporal en el top layer para transformar la tarjeta en su panel de detalle. */
const SHARED_ELEMENT_MS = 450;
const SHARED_ELEMENT_EASING = 'cubic-bezier(.22,1,.36,1)';
const sharedElementStates = new WeakMap();

function sharedElementSnapshot(element, rect) {
  const computed = getComputedStyle(element);
  const snapshot = document.createElement('div');
  snapshot.className = 'shared-transition-clone';
  snapshot.setAttribute('aria-hidden', 'true');
  snapshot.inert = true;
  snapshot.style.cssText = [
    `left:${rect.left}px`, `top:${rect.top}px`, `width:${rect.width}px`, `height:${rect.height}px`,
    `border-radius:${computed.borderRadius}`, `border:${computed.border}`, `background-color:${computed.backgroundColor}`,
    `background-image:${computed.backgroundImage}`, `box-shadow:${computed.boxShadow}`, `color:${computed.color}`,
    'padding:0', 'box-sizing:border-box', 'overflow:hidden'
  ].join(';');

  // Mantiene los contenidos (icono, título, importe) sin estirar el texto:
  // el contenedor cambia de tamaño y los elementos internos vuelven a fluir.
  const inner = document.createElement('div');
  const transferableClasses = ['movement-card', 'calendar-cell', 'event-expansion-detail'];
  inner.className = `shared-transition-clone-content ${transferableClasses.filter((name) => element.classList.contains(name)).join(' ')}`;
  inner.innerHTML = element.innerHTML;
  inner.style.cssText = [
    'width:100%', 'height:100%', 'min-width:0', 'min-height:0', 'max-width:none', 'max-height:none',
    'box-sizing:border-box', `display:${computed.display}`, `align-items:${computed.alignItems}`,
    `justify-content:${computed.justifyContent}`, `justify-items:${computed.justifyItems}`,
    `gap:${computed.gap}`, `padding:${computed.padding}`, 'margin:0', 'overflow:hidden',
    'border:0', 'border-radius:inherit', 'background:transparent', 'background-image:none', 'box-shadow:none',
    `font:${computed.font}`, `text-align:${computed.textAlign}`, `color:${computed.color}`
  ].join(';');
  snapshot.append(inner);

  snapshot.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  snapshot.querySelectorAll('[data-open],[data-edit],[data-delete],[data-toggle]').forEach((node) => {
    node.removeAttribute('data-open');
    node.removeAttribute('data-edit');
    node.removeAttribute('data-delete');
    node.removeAttribute('data-toggle');
  });
  snapshot.querySelectorAll('button,input,select,textarea,a').forEach((node) => {
    node.setAttribute('tabindex', '-1');
    if ('disabled' in node) node.disabled = true;
  });
  return snapshot;
}

function createSharedTransitionLayer() {
  const layer = document.createElement('dialog');
  layer.className = 'shared-transition-overlay';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  layer.show(); // No es modal: solo eleva el snapshot sobre el diálogo activo.
  return layer;
}

function sharedElementSourceFor(state) {
  if (state.source?.isConnected) return state.source;
  if (!state.key) return null;
  return [...document.querySelectorAll('[data-shared-element]')]
    .find((element) => element.dataset.sharedElement === state.key && element.getClientRects().length);
}

function runSharedElementMorph(fromElement, toElement, options = {}) {
  return new Promise((resolve) => {
    let layer = options.layer || null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      fromElement?.classList.remove('shared-transition-hidden');
      toElement?.classList.remove('shared-transition-hidden');
      if (layer?.open) layer.close();
      layer?.remove();
      resolve();
    };
    if (!fromElement?.isConnected || !toElement?.isConnected || fromElement === toElement ||
        matchMedia('(prefers-reduced-motion: reduce)').matches || typeof Element.prototype.animate !== 'function') {
      finish();
      return;
    }
    requestAnimationFrame(() => {
      const fromRect = fromElement.getBoundingClientRect();
      const toRect = toElement.getBoundingClientRect();
      if (!fromRect.width || !fromRect.height || !toRect.width || !toRect.height) {
        finish();
        return;
      }
      layer = createSharedTransitionLayer();
      const snapshot = sharedElementSnapshot(fromElement, fromRect);
      layer.append(snapshot);
      fromElement.classList.add('shared-transition-hidden');
      toElement.classList.add('shared-transition-hidden');
      const fromStyle = getComputedStyle(fromElement);
      const toStyle = getComputedStyle(toElement);
      let animation;
      try {
        animation = snapshot.animate([
          { left: `${fromRect.left}px`, top: `${fromRect.top}px`, width: `${fromRect.width}px`, height: `${fromRect.height}px`, transform: 'scale(1)', borderRadius: fromStyle.borderRadius, filter: 'brightness(1)', opacity: 1 },
          { left: `${toRect.left}px`, top: `${toRect.top}px`, width: `${toRect.width}px`, height: `${toRect.height}px`, transform: 'scale(1.006)', borderRadius: toStyle.borderRadius, filter: 'brightness(1.025)', opacity: 1 }
        ], { duration: SHARED_ELEMENT_MS, easing: SHARED_ELEMENT_EASING, fill: 'both' });
      } catch {
        finish();
        return;
      }
      animation.finished.catch(() => {}).finally(finish);
    });
  });
}

function startSharedElementTransition(source, target) {
  if (!source || !target) return Promise.resolve();
  const key = source.dataset.sharedElement || null;
  const isDialogTarget = target.tagName === 'DIALOG';
  if (isDialogTarget) target.classList.add('shared-transition-active');
  const promise = runSharedElementMorph(source, target).finally(() => {
    if (isDialogTarget) target.classList.remove('shared-transition-active');
  });
  sharedElementStates.set(target, { source, key });
  return promise;
}

function reverseSharedElementTransition(target, after = () => {}, closeImmediately = false) {
  const state = target ? sharedElementStates.get(target) : null;
  if (!state) { after(); return Promise.resolve(); }
  const source = sharedElementSourceFor(state);
  if (!source) {
    sharedElementStates.delete(target);
    after();
    return Promise.resolve();
  }
  const isDialogTarget = target.tagName === 'DIALOG';
  if (isDialogTarget) target.classList.add('shared-transition-active');
  // Conserva la referencia hasta terminar la animación inversa.
  return runSharedElementMorph(target, source).then(() => {
    if (isDialogTarget) target.classList.remove('shared-transition-active');
    sharedElementStates.delete(target);
    after();
  });
}

function appConfirm(message, options = {}) {
  return new Promise((resolve) => {
    const dialog = $('#confirmDialog');
    const cancel = $('#confirmCancel');
    const accept = $('#confirmAccept');
    let settled = false;
    $('#confirmTitle').textContent = options.title || 'Confirmar acción';
    $('#confirmMessage').textContent = message;
    accept.textContent = options.acceptLabel || 'Continuar';
    accept.classList.toggle('is-danger', Boolean(options.danger));
    cancel.hidden = options.cancelLabel === false;
    cancel.textContent = options.cancelLabel || 'Cancelar';
    const finish = (value) => {
      if (settled) return;
      settled = true;
      cancel.onclick = null;
      accept.onclick = null;
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('click', onBackdropClick);
      closeDialogSmooth(dialog, () => resolve(value));
    };
    const onCancel = (event) => { event.preventDefault(); finish(false); };
    const onBackdropClick = (event) => { if (event.target === dialog) finish(false); };
    cancel.onclick = () => finish(false);
    accept.onclick = () => finish(true);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('click', onBackdropClick);
    openDialogSmooth(dialog);
  });
}

function appNotice(message, title = 'Aviso') {
  return appConfirm(message, { title, acceptLabel: 'Entendido', cancelLabel: false });
}

['entryDialog', 'detailDialog'].forEach((id) => {
  const dialog = document.getElementById(id);
  dialog?.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (id === 'detailDialog') closeDetailWithSharedTransition();
    else closeDialogSmooth(dialog);
  });
});

const STORAGE_KEY = 'cronifin.entries';
const CUSTOM_CATEGORIES_KEY = 'cronifin.customCategories';
let entries = readJSON(STORAGE_KEY, []);
let customCategories = readJSON(CUSTOM_CATEGORIES_KEY, []);
let selected = new Date();
selected.setHours(12, 0, 0, 0);
let currentMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
let currentKind = 'payment';
let editingId = null;
let searchTerm = '';
let expansionDate = null;
let expandedItemId = null;

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

const paymentCategories = [
  ['Vivienda', '🏠'], ['Servicios básicos', '💡'], ['Internet y telefonía', '📱'],
  ['Alimentación', '🛒'], ['Restaurantes', '🍔'], ['Transporte', '🚗'],
  ['Salud', '🏥'], ['Educación', '🎓'], ['Deudas y tarjetas', '💳'],
  ['Suscripciones', '📺'], ['Seguros', '🛡️'], ['Impuestos y trámites', '🧾'],
  ['Ropa y calzado', '👕'], ['Cuidado personal', '🧴'], ['Entretenimiento', '🎮'],
  ['Gimnasio y deporte', '🏋️'], ['Mascotas', '🐶'], ['Familia', '👨‍👩‍👧'],
  ['Compras personales', '🛍️'], ['Combustible', '⛽'], ['Mantenimiento del vehículo', '🚘'],
  ['Hogar y mantenimiento', '🧰'], ['Viajes', '✈️'], ['Regalos', '🎁'], ['Ahorro', '🐷'], ['Otros', '✨']
].map(([name, emoji]) => ({ name, emoji }));

const incomeCategories = [
  ['Salario', '💼'], ['CTS y gratificaciones', '🏦'], ['Bonos y comisiones', '🏆'],
  ['Trabajo independiente', '💻'], ['Negocio', '🏪'], ['Alquileres', '🏠'],
  ['Inversiones', '📈'], ['Reembolsos', '↩️'], ['Regalos', '🎁'], ['Otros ingresos', '✨']
].map(([name, emoji]) => ({ name, emoji }));

const eventCategories = [
  ['Cumpleaños', '🎂'], ['Reunión laboral', '💼'], ['Reunión familiar', '👨‍👩‍👧'],
  ['Cita personal', '📅'], ['Cita médica', '🩺'], ['Aniversario', '💞'],
  ['Boda', '💍'], ['Reunión social', '🥳'], ['Viaje', '✈️'],
  ['Estudios', '🎓'], ['Trámites', '🏛️'], ['Celebración', '🎉'],
  ['Deporte', '⚽'], ['Evento cultural', '🎭'], ['Fecha importante', '📌'], ['Otro evento', '✨']
].map(([name, emoji]) => ({ name, emoji }));

const money = (value) => 'S/ ' + Number(value || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const todayKey = () => dateKey(new Date());
function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function monthKey(value) { return String(value || '').slice(0, 7); }
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function fmt(value, options = { day: 'numeric', month: 'short' }) {
  if (!value) return '';
  return new Date(`${value}T12:00:00`).toLocaleDateString('es-PE', options);
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(customCategories));
  render();
}
function monthEntries() {
  const month = dateKey(currentMonth).slice(0, 7);
  return entries.filter((item) => item.date?.startsWith(month));
}
function actualMonthEntries() {
  const month = dateKey(new Date()).slice(0, 7);
  return entries.filter((item) => item.date?.startsWith(month));
}
function sum(list) { return list.reduce((total, item) => total + Number(item.amount || 0), 0); }
function entryType(item) {
  return item.kind === 'income' ? 'Ingreso' : item.kind === 'event' ? 'Evento' : 'Pago';
}
function categoryEmoji(item) {
  if (item.categoryEmoji) return item.categoryEmoji;
  const pool = [...paymentCategories, ...incomeCategories, ...eventCategories, ...customCategories];
  return pool.find((category) => category.name === item.category)?.emoji || (item.kind === 'event' ? '📅' : item.kind === 'income' ? '↗️' : '↘️');
}
function entryIcon(item) {
  return item.kind === 'income' ? '↗' : item.kind === 'event' ? (categoryEmoji(item) || '📅') : (categoryEmoji(item) || '↘');
}
function eventTimeLabel(item) {
  if (item.kind !== 'event') return '';
  if (item.allDay || !item.time) return 'Todo el día';
  return new Date(`2000-01-01T${item.time}`).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
}
function card(item) {
  const isMoney = item.kind === 'payment' || item.kind === 'income';
  const status = item.kind === 'payment' ? (item.paid ? 'Pagado' : 'Pendiente') : entryType(item);
  const details = [fmt(item.date), item.kind === 'event' ? eventTimeLabel(item) : '', item.category || entryType(item), item.autoGenerated ? 'Recurrente' : ''].filter(Boolean).join(' · ');
  const amount = item.kind === 'payment' && item.amountPending ? '<div class="movement-amount amount-pending">Monto por definir</div>' : isMoney ? `<div class="movement-amount">${money(item.amount)}</div>` : '';
  return `<article class="movement-card" data-open="${esc(item.id)}" data-shared-element="entry:${esc(item.id)}" tabindex="0" role="button" aria-label="Ver detalle de ${esc(item.title)}">
    <div class="movement-symbol ${esc(item.kind)}">${esc(entryIcon(item))}</div>
    <div class="movement-main"><div class="movement-line"><div class="movement-copy"><b>${esc(item.title)}</b><small>${esc(details)}</small></div>${amount}</div>
      <div class="movement-controls">${item.kind === 'payment' ? `<button class="pay-button ${item.paid ? 'is-paid' : ''}" data-toggle="${esc(item.id)}" type="button"><span class="pay-check">${item.paid ? '✓' : '○'}</span>${item.paid ? 'Pagado' : 'Marcar pagado'}</button>` : `<span class="status-pill ${item.kind !== 'payment' ? 'neutral' : ''}">${status}</span>`}
        <div class="movement-actions"><button class="icon-action" data-edit="${esc(item.id)}" type="button" aria-label="Editar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z"/></svg></button><button class="icon-action delete-action" data-delete="${esc(item.id)}" type="button" aria-label="Eliminar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button></div>
      </div>
    </div>
  </article>`;
}
function empty(message) { return `<div class="empty-state">${message}</div>`; }

/* Migración segura: los antiguos recordatorios pasan a ser eventos; las instancias
   de recurrencia antiguas dejan de actuar como plantillas para evitar duplicados. */
function migrateLegacyData() {
  let changed = false;
  for (const item of entries) {
    if (item.kind === 'reminder') {
      item.kind = 'event';
      item.category = item.category || 'Otro evento';
      item.categoryEmoji = item.categoryEmoji || '📌';
      item.allDay = item.allDay ?? true;
      changed = true;
    }
    if (item.autoGenerated && item.recurrence === 'monthly') {
      item.recurrence = null;
      item.recurrenceInstance = true;
      changed = true;
    }
    if (item.kind === 'payment' && item.recurrence === 'monthly' && !item.autoGenerated) {
      item.amountMode = item.amountMode || 'fixed';
      const originalDate = new Date(`${item.date}T12:00:00`);
      const lastDay = new Date(originalDate.getFullYear(), originalDate.getMonth() + 1, 0).getDate();
      item.monthRule = item.monthRule || (originalDate.getDate() === lastDay ? 'month-end' : 'same-day');
      item.anchorDay = item.anchorDay || originalDate.getDate();
      item.seriesId = item.seriesId || `series_${item.id}`;
    }
  }
  // La versión anterior podía extender una serie muchos años por delante.
  // Conservamos historial y cuotas ajustadas, pero dejamos solo el horizonte
  // de los próximos 12 meses para que el calendario no se llene de cuotas lejanas.
  const now = new Date();
  const horizonDate = new Date(now.getFullYear(), now.getMonth() + 13, 0);
  const horizonKey = dateKey(horizonDate);
  const roots = new Map(entries.filter((item) => item.seriesId && !item.autoGenerated).map((item) => [item.seriesId, item]));
  const before = entries.length;
  entries = entries.filter((item) => {
    if (!item.autoGenerated || !item.seriesId || item.date <= horizonKey || item.paid || item.amountManuallyEdited) return true;
    const root = roots.get(item.seriesId);
    if (!root) return true;
    if (Number(item.amount || 0) !== Number(root.amount || 0)) {
      item.amountManuallyEdited = true;
      changed = true;
      return true;
    }
    changed = true;
    return false;
  });
  if (entries.length !== before) changed = true;
  if (changed) localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
function recurringDate(template, year, month) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  const day = template.monthRule === 'month-end' ? lastDay : Math.min(Number(template.anchorDay || new Date(`${template.date}T12:00:00`).getDate()), lastDay);
  return dateKey(new Date(year, month, day));
}
function ensureRecurring() {
  let changed = false;
  const templates = entries.filter((item) => item.kind === 'payment' && item.recurrence === 'monthly' && item.seriesId && !item.autoGenerated);
  for (const template of templates) {
    const start = new Date(`${template.date}T12:00:00`);
    const now = new Date();
    const horizon = new Date(now.getFullYear(), now.getMonth() + 12, 1);
    const maxOffset = Math.max(1, (horizon.getFullYear() - start.getFullYear()) * 12 + (horizon.getMonth() - start.getMonth()));
    let firstOffset = 1;
    while (firstOffset <= maxOffset && recurringDate(template, start.getFullYear(), start.getMonth() + firstOffset) < todayKey()) firstOffset++;
    for (let offset = firstOffset; offset <= maxOffset; offset++) {
      const date = recurringDate(template, start.getFullYear(), start.getMonth() + offset);
      const targetMonth = monthKey(date);
      const exists = entries.some((item) => item.seriesId === template.seriesId && monthKey(item.date) === targetMonth);
      if (exists) continue;
      const variable = template.amountMode === 'variable';
      entries.push({
        ...template,
        id: `${template.seriesId}_${targetMonth}`,
        date,
        amount: variable ? 0 : Number(template.amount || 0),
        amountPending: variable,
        paid: false,
        autoGenerated: true,
        recurrenceInstance: true,
        recurrence: null
      });
      changed = true;
    }
  }
  if (changed) localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function sortedUpcoming(list) {
  return [...list].sort((a, b) => {
    const today = todayKey();
    const aPast = a.date < today ? 1 : 0;
    const bPast = b.date < today ? 1 : 0;
    return aPast - bPast || a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || ''));
  });
}
function renderHome() {
  const month = actualMonthEntries();
  const payments = month.filter((item) => item.kind === 'payment');
  const paid = sum(payments.filter((item) => item.paid));
  const total = sum(payments);
  const income = sum(month.filter((item) => item.kind === 'income'));
  $('#total').textContent = money(total);
  $('#paid').textContent = '● Pagado ' + money(paid);
  $('#pending').textContent = '● Pendiente ' + money(total - paid);
  $('#progress').style.width = (total ? Math.min(100, paid / total * 100) : 0) + '%';
  $('#homeIncome').textContent = money(income);
  $('#homeSpent').textContent = money(paid);
  const filtered = sortedUpcoming(month).filter((item) => (item.title + ' ' + (item.category || '') + ' ' + entryType(item)).toLowerCase().includes(searchTerm));
  $('#payments').innerHTML = filtered.length ? filtered.slice(0, 20).map(card).join('') : empty(searchTerm ? 'No encontramos movimientos con esa búsqueda.' : 'Todavía no tienes movimientos. Pulsa <b>Nuevo</b> para registrar tu primer pago o evento.');
}
const CALENDAR_MOTION_MS = 450;
const CALENDAR_EASING = 'cubic-bezier(.22,.78,.22,1)';

let calendarSelectionAnimation = null;
let calendarSelectionFinish = null;

function finishCalendarSelectionMorph() {
  if (calendarSelectionFinish) calendarSelectionFinish(true);
}

function captureCalendarLayout() {
  // Si el usuario navega mientras el resaltado está en movimiento, completa
  // primero ese estado para que FLIP parta de una geometría estable.
  finishCalendarSelectionMorph();
  const grid = $('#calendarGrid');
  if (!grid) return null;
  return {
    cells: [...grid.querySelectorAll('[data-day]')].map((cell) => ({
      key: cell.dataset.day,
      rect: cell.getBoundingClientRect(),
      clone: cell.cloneNode(true)
    }))
  };
}

function animateCalendarLayout(previousLayout, direction = 1) {
  if (!previousLayout || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const grid = $('#calendarGrid');
  if (!grid) return;

  // El contenedor realiza un acercamiento discreto mientras los días hacen FLIP.
  const gridZoom = grid.animate(
    [
      { opacity: .94, transform: `translate3d(${direction * 5}px,0,0) scale(.986)` },
      { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }
    ],
    { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
  );
  gridZoom.onfinish = () => { grid.style.transform = ''; grid.style.opacity = ''; };
  const currentCells = [...grid.querySelectorAll('[data-day]')];
  const currentByKey = new Map(currentCells.map((cell) => [cell.dataset.day, cell]));
  const previousByKey = new Map(previousLayout.cells.map((item) => [item.key, item]));
  const gridRect = grid.getBoundingClientRect();

  // Días que salen del mes se desvanecen suavemente en su posición anterior.
  previousLayout.cells.forEach((item) => {
    if (currentByKey.has(item.key)) return;
    const ghost = item.clone;
    ghost.classList.remove('selected', 'today');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-day');
    ghost.tabIndex = -1;
    ghost.style.position = 'absolute';
    ghost.style.left = `${item.rect.left - gridRect.left}px`;
    ghost.style.top = `${item.rect.top - gridRect.top}px`;
    ghost.style.width = `${item.rect.width}px`;
    ghost.style.height = `${item.rect.height}px`;
    ghost.style.margin = '0';
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '3';
    ghost.style.transformOrigin = 'center';
    grid.appendChild(ghost);
    const animation = ghost.animate(
      [
        { opacity: .88, transform: 'translate3d(0,0,0) scale(1)' },
        { opacity: 0, transform: `translate3d(0,${direction * -7}px,0) scale(.9)` }
      ],
      { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING, fill: 'forwards' }
    );
    animation.onfinish = () => ghost.remove();
  });

  currentCells.forEach((cell, index) => {
    const previous = previousByKey.get(cell.dataset.day);
    const currentRect = cell.getBoundingClientRect();
    if (previous) {
      const previousDots = previous.clone.querySelector('.calendar-dots')?.innerHTML || '';
      const currentDots = cell.querySelector('.calendar-dots');
      if (currentDots && previousDots !== currentDots.innerHTML) {
        currentDots.animate(
          [
            { opacity: 0, transform: 'scale(.72)' },
            { opacity: 1, transform: 'scale(1)' }
          ],
          { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
        );
      }
      const dx = previous.rect.left - currentRect.left;
      const dy = previous.rect.top - currentRect.top;
      const sx = currentRect.width ? previous.rect.width / currentRect.width : 1;
      const sy = currentRect.height ? previous.rect.height / currentRect.height : 1;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || Math.abs(sx - 1) > .01 || Math.abs(sy - 1) > .01) {
        cell.animate(
          [
            { opacity: .92, transform: `translate3d(${dx}px,${dy}px,0) scale(${sx},${sy})` },
            { opacity: 1, transform: 'translate3d(0,0,0) scale(1,1)' }
          ],
          { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
        );
      }
    } else {
      cell.animate(
        [
          { opacity: 0, transform: `translate3d(0,${direction * 7}px,0) scale(.91)` },
          { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }
        ],
        { duration: CALENDAR_MOTION_MS, delay: Math.min(index % 7, 6) * 10, easing: CALENDAR_EASING }
      );
    }
  });
}

function animateCalendarContext(date = null) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  ['.day-heading', '#dayItems'].forEach((selector, index) => {
    const element = $(selector);
    if (!element) return;
    element.animate(
      [
        { opacity: .72, transform: `translate3d(0,${index ? 9 : 5}px,0) scale(.986)`, filter: 'blur(.6px)' },
        { opacity: 1, transform: 'translate3d(0,0,0) scale(1)', filter: 'blur(0)' }
      ],
      { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
    );
  });
  if (date) {
    const selectedAgenda = [...document.querySelectorAll('#dayItems [data-agenda-date]')]
      .find((element) => element.dataset.agendaDate === date);
    const contextualContent = selectedAgenda || $('#dayItems .empty-state');
    if (contextualContent) contextualContent.animate(
      [
        { opacity: .72, transform: 'translate3d(0,10px,0) scale(.982)' },
        { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }
      ],
      { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
    );
  }
}

function animateCalendarSelectionMorph(previous, target) {
  const grid = $('#calendarGrid');
  if (!grid || !target) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    previous?.classList.remove('selected');
    target.classList.add('selected');
    return;
  }
  if (!previous || previous === target) {
    target.classList.add('selected');
    target.animate(
      [
        { opacity: .78, transform: 'scale(.91)' },
        { opacity: 1, transform: 'scale(1.045)', offset: .62 },
        { opacity: 1, transform: 'scale(1)' }
      ],
      { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING }
    );
    return;
  }

  const previousRect = previous.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const gridRect = grid.getBoundingClientRect();
  const previousStyle = getComputedStyle(previous);
  const targetStyle = getComputedStyle(target);
  const morph = document.createElement('span');
  morph.className = 'calendar-selection-morph';
  morph.setAttribute('aria-hidden', 'true');
  morph.style.left = `${previousRect.left - gridRect.left}px`;
  morph.style.top = `${previousRect.top - gridRect.top}px`;
  morph.style.width = `${previousRect.width}px`;
  morph.style.height = `${previousRect.height}px`;
  morph.style.background = previousStyle.background;
  morph.style.border = previousStyle.border;
  morph.style.borderRadius = previousStyle.borderRadius;
  morph.style.boxShadow = previousStyle.boxShadow;
  grid.append(morph);

  previous.classList.remove('selected');
  target.classList.add('calendar-selection-underlay');
  let completed = false;
  let animation = null;
  const finish = (commit) => {
    if (completed) return;
    completed = true;
    morph.remove();
    target.classList.remove('calendar-selection-underlay');
    if (commit) target.classList.add('selected');
    if (calendarSelectionAnimation === animation) calendarSelectionAnimation = null;
    if (calendarSelectionFinish === finish) calendarSelectionFinish = null;
  };
  calendarSelectionFinish = finish;
  animation = morph.animate(
    [
      {
        left: `${previousRect.left - gridRect.left}px`, top: `${previousRect.top - gridRect.top}px`,
        width: `${previousRect.width}px`, height: `${previousRect.height}px`,
        borderRadius: previousStyle.borderRadius, transform: 'scale(1)', opacity: 1, filter: 'brightness(1)'
      },
      {
        left: `${(previousRect.left + targetRect.left) / 2 - gridRect.left}px`,
        top: `${(previousRect.top + targetRect.top) / 2 - gridRect.top}px`,
        width: `${(previousRect.width + targetRect.width) / 2}px`,
        height: `${(previousRect.height + targetRect.height) / 2}px`,
        borderRadius: '19px', transform: 'scale(1.035)', opacity: 1, filter: 'brightness(1.035)', offset: .58
      },
      {
        left: `${targetRect.left - gridRect.left}px`, top: `${targetRect.top - gridRect.top}px`,
        width: `${targetRect.width}px`, height: `${targetRect.height}px`,
        borderRadius: targetStyle.borderRadius, transform: 'scale(1)', opacity: 1, filter: 'brightness(1)'
      }
    ],
    { duration: CALENDAR_MOTION_MS, easing: CALENDAR_EASING, fill: 'both' }
  );
  calendarSelectionAnimation = animation;
  animation.addEventListener('finish', () => finish(true), { once: true });
  animation.addEventListener('cancel', () => finish(false), { once: true });
}

function selectCalendarDate(button) {
  finishCalendarSelectionMorph();
  const grid = $('#calendarGrid');
  const previous = grid.querySelector('.calendar-cell.selected');
  const key = button.dataset.day;
  selected = new Date(`${key}T12:00:00`);
  previous?.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');

  // Si el día tiene movimientos, la transición compartida de fecha a panel
  // realiza el zoom contextual. Si está vacío, el resaltado viaja entre celdas.
  const hasDayItems = dayItemsFor(key).length > 0;
  if (hasDayItems) {
    previous?.classList.remove('selected');
    button.classList.add('selected');
  } else {
    animateCalendarSelectionMorph(previous, button);
  }

  // Se conserva íntegra la lógica actual de agenda, fechas y movimientos.
  renderDay();
  animateCalendarContext(key);
  if (hasDayItems) openEventExpansion(key, button);
}

function renderCalendar(options = {}) {
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const first = new Date(year, month, 1);
  const start = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  $('#monthLabel').textContent = currentMonth.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' }).replace(/^./, (char) => char.toUpperCase());
  let html = '';
  const totalCells = Math.ceil((start + days) / 7) * 7;
  for (let index = 0; index < totalCells; index++) {
    const day = index - start + 1;
    const date = new Date(year, month, day);
    const key = dateKey(date);
    const inMonth = date.getMonth() === month;
    const items = entries.filter((item) => item.date === key);
    const dots = items.slice(0, 4).map((item) => `<i class="${item.kind === 'event' ? 'event' : ''}"></i>`).join('');
    html += `<button type="button" class="calendar-cell ${inMonth ? '' : 'outside'} ${key === dateKey(selected) ? 'selected' : ''} ${key === todayKey() ? 'today' : ''}" data-day="${key}" data-shared-element="calendar-date:${key}" aria-pressed="${key === dateKey(selected)}" aria-label="${date.toLocaleDateString('es-PE',{weekday:'long',day:'numeric',month:'long'})}">${date.getDate()}<span class="calendar-dots">${dots}</span></button>`;
  }
  $('#calendarGrid').innerHTML = html;
  $$('#calendarGrid [data-day]').forEach((button) => button.onclick = () => selectCalendarDate(button));
  renderDay();
  if (options.previousLayout) animateCalendarLayout(options.previousLayout, options.direction ?? 1);
  if (options.animateContext) animateCalendarContext();
}
function renderDay() {
  const month = dateKey(currentMonth).slice(0, 7);
  const list = entries.filter((item) => monthKey(item.date) === month)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time || '').localeCompare(String(b.time || '')));
  $('#dayTitle').textContent = currentMonth.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());
  $('#dayCount').textContent = list.length + ' ' + (list.length === 1 ? 'actividad' : 'actividades');
  if (!list.length) { $('#dayItems').innerHTML = empty('No hay actividades este mes. Puedes añadir un pago o un evento.'); return; }
  const groups = new Map();
  list.forEach(item => { if (!groups.has(item.date)) groups.set(item.date, []); groups.get(item.date).push(item); });
  $('#dayItems').innerHTML = [...groups.entries()].map(([date, items]) => `<section class="agenda-day ${date === dateKey(selected) ? 'is-selected-date' : ''}" data-agenda-date="${date}"><h4>${new Date(date+'T12:00:00').toLocaleDateString('es-PE',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toUpperCase())}</h4><div class="movement-list">${items.map(card).join('')}</div></section>`).join('');
}

const EVENT_EXPANSION_MS = 350;
const EVENT_EXPANSION_EASING = 'cubic-bezier(.22,.78,.22,1)';

function dayItemsFor(date) {
  return entries.filter((item) => item.date === date)
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) || a.title.localeCompare(b.title));
}

function renderEventExpansionContent(date, keepExpanded = false) {
  const dialog = $('#eventExpansionDialog');
  const items = dayItemsFor(date);
  if (!items.length) return false;
  const dateObj = new Date(`${date}T12:00:00`);
  $('#eventExpansionTitle').textContent = dateObj.toLocaleDateString('es-PE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).replace(/^./, (char) => char.toUpperCase());
  $('#eventExpansionCount').textContent = `${items.length} ${items.length === 1 ? 'actividad' : 'actividades'}`;
  $('#eventExpansionList').innerHTML = items.map(card).join('');
  const detail = $('#eventExpansionDetail');
  const activeId = keepExpanded ? expandedItemId : null;
  if (activeId && items.some((item) => item.id === activeId)) {
    renderExpandedEventItem(activeId, false);
  } else {
    expandedItemId = null;
    detail.hidden = true;
    detail.innerHTML = '';
    detail.style.height = '';
  }
  return true;
}

function openEventExpansion(date, sourceElement = null) {
  const dialog = $('#eventExpansionDialog');
  if (!dayItemsFor(date).length) {
    if (dialog?.open) closeEventExpansion();
    return;
  }
  expansionDate = date;
  expandedItemId = null;
  renderEventExpansionContent(date, false);
  openDialogSmooth(dialog);
  if (sourceElement) startSharedElementTransition(sourceElement, dialog);
}

function finishCloseEventExpansion(dialog, afterClose) {
  closeDialogSmooth(dialog, () => {
    expansionDate = null;
    expandedItemId = null;
    $('#eventExpansionDetail').hidden = true;
    $('#eventExpansionDetail').innerHTML = '';
    $('#eventExpansionList').innerHTML = '';
    afterClose?.();
  }, EVENT_EXPANSION_MS);
}

function closeEventExpansion(afterClose) {
  const dialog = $('#eventExpansionDialog');
  if (!dialog?.open) {
    expansionDate = null;
    expandedItemId = null;
    afterClose?.();
    return;
  }
  const detail = $('#eventExpansionDetail');
  const closeParent = () => {
    const hasSharedOrigin = sharedElementStates.has(dialog);
    reverseSharedElementTransition(dialog, () => {
      if (hasSharedOrigin) {
        closeDialogSmooth(dialog, () => {
          expansionDate = null;
          expandedItemId = null;
          detail.hidden = true;
          detail.innerHTML = '';
          $('#eventExpansionList').innerHTML = '';
          afterClose?.();
        }, 0);
      } else finishCloseEventExpansion(dialog, afterClose);
    });
  };
  if (detail && !detail.hidden && sharedElementStates.has(detail)) {
    reverseSharedElementTransition(detail, closeParent);
  } else {
    closeParent();
  }
}

function eventExpansionDetailMarkup(item) {
  const isMoney = item.kind === 'payment' || item.kind === 'income';
  const recurring = item.kind === 'payment' && (item.recurrence === 'monthly' || item.autoGenerated || Boolean(item.seriesId));
  const status = item.kind === 'payment' ? (item.paid ? 'Pagado' : 'Pendiente') : item.kind === 'event' ? 'Programado' : 'Registrado';
  const amountLabel = item.amountPending ? 'Monto por definir' : isMoney ? money(item.amount) : 'No aplica';
  const frequency = recurring ? 'Mensual' : 'Única vez';
  const isSeriesRoot = recurring && item.recurrence === 'monthly' && !item.autoGenerated;
  const editLabel = isSeriesRoot ? 'Editar serie' : recurring ? 'Editar cuota' : 'Editar';
  const deleteLabel = isSeriesRoot ? 'Eliminar serie' : recurring ? 'Eliminar cuota' : 'Eliminar';
  const timeMarkup = item.kind === 'event'
    ? `<div class="event-expansion-info"><small>Horario</small><b>${esc(item.allDay || !item.time ? 'Todo el día' : eventTimeLabel(item))}</b></div>`
    : '';
  return `<div class="event-expansion-detail-inner">
    <button class="event-expansion-back" type="button" id="eventExpansionBack"><span aria-hidden="true">‹</span> Todos los movimientos del día</button>
    <div class="event-expansion-item-heading" data-stagger="1">
      <span class="event-expansion-item-icon ${esc(item.kind)}">${esc(entryIcon(item))}</span>
      <div><p class="event-expansion-item-type">${esc(entryType(item))} · ${esc(item.category || 'Sin categoría')}</p><h3>${esc(item.title)}</h3></div>
    </div>
    <div class="event-expansion-info-grid" data-stagger="2">
      <div class="event-expansion-info"><small>Importe</small><b>${esc(amountLabel)}</b></div>
      <div class="event-expansion-info"><small>Fecha</small><b>${esc(fmt(item.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</b></div>
      <div class="event-expansion-info"><small>Categoría</small><b>${esc(item.category || 'Sin categoría')}</b></div>
      <div class="event-expansion-info"><small>Frecuencia</small><b>${frequency}</b></div>
      <div class="event-expansion-info"><small>Estado</small><b>${status}</b></div>
      ${timeMarkup}
    </div>
    ${recurring ? `<p class="event-expansion-recurring-note" data-stagger="3">${isSeriesRoot ? 'Este es el pago base: editarlo permite actualizar la serie y sus próximos vencimientos.' : 'Esta es una cuota mensual generada: editarla o eliminarla afecta esta cuota individual.'}</p>` : ''}
    <div class="event-expansion-actions" data-stagger="4">
      ${item.kind === 'payment' ? `<button type="button" class="pay-button ${item.paid ? 'is-paid' : ''}" data-toggle="${esc(item.id)}"><span class="pay-check">${item.paid ? '✓' : '○'}</span>${item.paid ? 'Marcar pendiente' : 'Marcar pagado'}</button>` : ''}
      <button type="button" class="event-expansion-edit" data-edit="${esc(item.id)}">${editLabel}</button>
      <button type="button" class="event-expansion-delete" data-delete="${esc(item.id)}" aria-label="${deleteLabel}">${deleteLabel}</button>
    </div>
  </div>`;
}

function renderExpandedEventItem(id, animate = true, sourceElement = null) {
  const item = entries.find((entry) => entry.id === id && entry.date === expansionDate);
  if (!item) {
    expandedItemId = null;
    $('#eventExpansionDetail').hidden = true;
    $('#eventExpansionDetail').innerHTML = '';
    return;
  }
  expandedItemId = id;
  const detail = $('#eventExpansionDetail');
  detail.innerHTML = eventExpansionDetailMarkup(item);
  detail.hidden = false;
  detail.style.height = 'auto';
  if (sourceElement) detail.style.height = `${detail.scrollHeight}px`;
  $$('#eventExpansionList .movement-card').forEach((movement) => {
    movement.classList.toggle('is-expanded-source', movement.dataset.open === id);
    movement.setAttribute('aria-expanded', String(movement.dataset.open === id));
  });
  $('#eventExpansionBack').onclick = collapseEventExpansionDetail;
  if (sourceElement) {
    startSharedElementTransition(sourceElement, detail).then(() => {
      if (expandedItemId === id) detail.style.height = 'auto';
    });
    detail.querySelectorAll('[data-stagger]').forEach((element) => {
      const stagger = Number(element.dataset.stagger || 0);
      element.animate([
        { opacity: 0, transform: 'translate3d(0,7px,0)' },
        { opacity: 1, transform: 'translate3d(0,0,0)' }
      ], { duration: 230, delay: 55 * stagger, easing: EVENT_EXPANSION_EASING, fill: 'both' });
    });
  } else if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const height = detail.scrollHeight;
    detail.animate([
      { opacity: 0, height: '0px', transform: 'translate3d(0,12px,0) scale(.985)' },
      { opacity: 1, height: `${height}px`, transform: 'translate3d(0,0,0) scale(1)' }
    ], { duration: EVENT_EXPANSION_MS, easing: EVENT_EXPANSION_EASING }).onfinish = () => {
      if (expandedItemId === id) detail.style.height = 'auto';
    };
    detail.querySelectorAll('[data-stagger]').forEach((element) => {
      const stagger = Number(element.dataset.stagger || 0);
      element.animate([
        { opacity: 0, transform: 'translate3d(0,7px,0)' },
        { opacity: 1, transform: 'translate3d(0,0,0)' }
      ], { duration: 230, delay: 55 * stagger, easing: EVENT_EXPANSION_EASING, fill: 'both' });
    });
  } else {
    detail.style.height = 'auto';
  }
}

function expandEventItem(id, sourceElement = null) {
  const source = sourceElement || $(`#eventExpansionList [data-open="${CSS.escape(id)}"]`);
  source?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  renderExpandedEventItem(id, true, source);
}

function collapseEventExpansionDetail() {
  const detail = $('#eventExpansionDetail');
  if (detail.hidden) return;
  if (sharedElementStates.has(detail)) {
    reverseSharedElementTransition(detail, () => {
      detail.hidden = true;
      detail.innerHTML = '';
      detail.style.height = '';
      expandedItemId = null;
      $$('#eventExpansionList .movement-card').forEach((movement) => {
        movement.classList.remove('is-expanded-source');
        movement.removeAttribute('aria-expanded');
      });
    });
    return;
  }
  const currentHeight = detail.getBoundingClientRect().height;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    detail.hidden = true;
    detail.innerHTML = '';
    detail.style.height = '';
    expandedItemId = null;
    $$('#eventExpansionList .movement-card').forEach((movement) => {
      movement.classList.remove('is-expanded-source');
      movement.removeAttribute('aria-expanded');
    });
    return;
  }
  detail.animate([
    { opacity: 1, height: `${currentHeight}px`, transform: 'translate3d(0,0,0) scale(1)' },
    { opacity: 0, height: '0px', transform: 'translate3d(0,8px,0) scale(.985)' }
  ], { duration: 250, easing: EVENT_EXPANSION_EASING }).onfinish = () => {
    detail.hidden = true;
    detail.innerHTML = '';
    detail.style.height = '';
    expandedItemId = null;
    $$('#eventExpansionList .movement-card').forEach((movement) => {
      movement.classList.remove('is-expanded-source');
      movement.removeAttribute('aria-expanded');
    });
  };
}

function refreshEventExpansion() {
  const dialog = $('#eventExpansionDialog');
  if (!dialog?.open || !expansionDate) return;
  if (!renderEventExpansionContent(expansionDate, true)) closeEventExpansion();
}

$('#closeEventExpansion').onclick = () => closeEventExpansion();
$('#eventExpansionDialog').addEventListener('click', (event) => {
  if (event.target === $('#eventExpansionDialog')) closeEventExpansion();
});
$('#eventExpansionDialog').addEventListener('cancel', (event) => {
  event.preventDefault();
  closeEventExpansion();
});

function renderFinance() {
  const month = monthEntries();
  const payments = month.filter((item) => item.kind === 'payment');
  const paid = sum(payments.filter((item) => item.paid));
  const pending = sum(payments.filter((item) => !item.paid));
  const income = sum(month.filter((item) => item.kind === 'income'));
  $('#available').textContent = money(income - paid);
  $('#income').textContent = money(income);
  $('#spent').textContent = money(paid);
  $('#due').textContent = money(pending);
  $('#financePaid').textContent = money(paid);
  $('#financePending').textContent = money(pending);
  const percentage = paid + pending ? Math.round(paid / (paid + pending) * 100) : 0;
  $('#paidPercent').textContent = percentage + '%';
  $('#donut').style.background = `conic-gradient(#20a83b ${percentage * 3.6}deg,#f2a016 ${percentage * 3.6}deg 360deg)`;
  const recent = [...month].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  $('#financeRecent').innerHTML = recent.length ? recent.map(card).join('') : empty('Aún no hay movimientos para mostrar.');
}
function render() {
  renderHome();
  const previousLayout = captureCalendarLayout();
  renderCalendar(previousLayout ? { previousLayout, direction: 0 } : {});
  renderFinance();
  updateThemeButtons();
  refreshEventExpansion();
}

function switchPage(id) {
  $$('.page').forEach((page) => {
    if (page.id === id) {
      page.classList.remove('active-page');
      void page.offsetWidth;
      page.classList.add('active-page');
    } else page.classList.remove('active-page');
  });
  $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.page === id));
  const nav = $('.bottom-nav');
  const active = $('.nav-item.active');
  if (nav && active) nav.style.setProperty('--active-index', String($$('.nav-item').indexOf(active)));
  $('#floatingAdd').style.display = id === 'home' ? 'none' : 'grid';
  document.body.classList.toggle('non-home-page', id !== 'home');
  const hero = $('.hero');
  hero?.classList.toggle('hero-page-hidden', id !== 'home');
  if (id === 'home') {
    resetHeaderScrollTracking();
    animateHeaderTo(0);
  } else {
    headerTarget = 0;
    resetHeaderScrollTracking();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
$$('.nav-item').forEach((button) => button.onclick = () => switchPage(button.dataset.page));

/* CRONIFIN 2.11 — Smooth Collapsing Header.
   A single progress value drives height, content opacity, translation and green glow.
   The header stays mounted; the greeting and balance card are never display:none. */
const heroHeader = $('.hero');
const heroInner = heroHeader?.querySelector('.hero-inner');
const heroTopbar = heroHeader?.querySelector('.topbar');
const heroCopy = heroHeader?.querySelector('.hero-copy');
const heroBalance = heroHeader?.querySelector('.balance-card');
let headerExpandedHeight = 0;
let headerCompactHeight = 0;
let headerExpandedPaddingBottom = 0;
let headerProgress = 0;
let headerTarget = 0;
let headerAnimationFrom = 0;
let headerAnimationStartedAt = 0;
let headerAnimationFrame = 0;
let headerPreviousY = window.scrollY;
let headerDirectionTravel = 0;
let headerIgnoreScrollUntil = 0;
const HEADER_ANIMATION_MS = 420;
const HEADER_COLLAPSE_START_Y = 92;
const HEADER_DOWN_THRESHOLD = 19;
const HEADER_UP_THRESHOLD = 17;

function measureHeaderHeights() {
  if (!heroHeader || !heroInner || !heroTopbar) return;
  // Measure the natural expanded layout, not the currently animated inline height.
  // Clearing/restoring these inline values happens synchronously before the next paint.
  const savedHeight = heroHeader.style.height;
  const savedPaddingBottom = heroHeader.style.paddingBottom;
  const wasPageHidden = heroHeader.classList.contains('hero-page-hidden');
  heroHeader.classList.remove('hero-page-hidden');
  heroHeader.style.removeProperty('height');
  heroHeader.style.removeProperty('padding-bottom');
  const style = getComputedStyle(heroHeader);
  const paddingTop = parseFloat(style.paddingTop) || 0;
  headerExpandedPaddingBottom = parseFloat(style.paddingBottom) || 0;
  const measured = heroHeader.getBoundingClientRect().height;
  const innerMeasured = heroInner.getBoundingClientRect().height + paddingTop + headerExpandedPaddingBottom;
  headerExpandedHeight = Math.max(measured, innerMeasured);
  headerCompactHeight = paddingTop + heroTopbar.getBoundingClientRect().height + 9;
  headerCompactHeight = Math.min(headerCompactHeight, headerExpandedHeight - 24);
  heroHeader.style.height = savedHeight;
  heroHeader.style.paddingBottom = savedPaddingBottom;
  if (wasPageHidden) heroHeader.classList.add('hero-page-hidden');
}

function clamp01(value) { return Math.max(0, Math.min(1, value)); }
function cubicBezierEase(progress) {
  const x = clamp01(progress);
  const x1 = 0.22, y1 = 1, x2 = 0.36, y2 = 1;
  let low = 0, high = 1, t = x;
  for (let i = 0; i < 14; i++) {
    const inv = 1 - t;
    const curveX = 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t;
    if (curveX < x) low = t; else high = t;
    t = (low + high) / 2;
  }
  const inv = 1 - t;
  return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t;
}

function applyHeaderProgress(progress) {
  if (!heroHeader || !heroInner) return;
  const p = clamp01(progress);
  headerProgress = p;
  const currentHeight = headerExpandedHeight + (headerCompactHeight - headerExpandedHeight) * p;
  const currentBottomPadding = headerExpandedPaddingBottom + (9 - headerExpandedPaddingBottom) * p;
  const copyOpacity = clamp01((0.94 - p) / 0.70);
  const balanceOpacity = clamp01((0.82 - p) / 0.56);
  heroHeader.style.height = `${currentHeight.toFixed(2)}px`;
  heroHeader.style.paddingBottom = `${currentBottomPadding.toFixed(2)}px`;
  heroHeader.style.setProperty('--header-progress', p.toFixed(4));
  heroHeader.style.setProperty('--header-copy-opacity', copyOpacity.toFixed(4));
  heroHeader.style.setProperty('--header-balance-opacity', balanceOpacity.toFixed(4));
  heroHeader.style.setProperty('--header-copy-shift', `${(-p * 18).toFixed(2)}px`);
  heroHeader.style.setProperty('--header-balance-shift', `${(-p * 24).toFixed(2)}px`);
  heroHeader.style.setProperty('--header-glow-opacity', (1 - p * 0.58).toFixed(4));
  heroHeader.style.setProperty('--header-glow-shift', `${(p * 10).toFixed(2)}px`);
  heroHeader.style.setProperty('--header-corner-radius', `${(42 - p * 13).toFixed(2)}px`);
  if (heroCopy) {
    heroCopy.style.pointerEvents = copyOpacity < 0.08 ? 'none' : '';
    heroCopy.setAttribute('aria-hidden', copyOpacity < 0.08 ? 'true' : 'false');
  }
  if (heroBalance) {
    heroBalance.style.pointerEvents = balanceOpacity < 0.08 ? 'none' : '';
    heroBalance.setAttribute('aria-hidden', balanceOpacity < 0.08 ? 'true' : 'false');
  }
  heroHeader.classList.remove('hero-scroll-hidden');
}

function animateHeaderTo(target) {
  if (!heroHeader || document.body.classList.contains('non-home-page')) return;
  const nextTarget = clamp01(target);
  if (Math.abs(nextTarget - headerProgress) < 0.001 && !headerAnimationFrame) {
    headerTarget = nextTarget;
    return;
  }
  headerTarget = nextTarget;
  headerAnimationFrom = headerProgress;
  headerAnimationStartedAt = performance.now();
  if (headerAnimationFrame) cancelAnimationFrame(headerAnimationFrame);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration = reducedMotion ? 1 : HEADER_ANIMATION_MS;
  const tick = (now) => {
    const elapsed = Math.min(1, (now - headerAnimationStartedAt) / duration);
    const eased = cubicBezierEase(elapsed);
    applyHeaderProgress(headerAnimationFrom + (headerTarget - headerAnimationFrom) * eased);
    if (elapsed < 1) {
      headerAnimationFrame = requestAnimationFrame(tick);
    } else {
      applyHeaderProgress(headerTarget);
      headerAnimationFrame = 0;
    }
  };
  headerAnimationFrame = requestAnimationFrame(tick);
}

function resetHeaderScrollTracking() {
  headerPreviousY = window.scrollY;
  headerDirectionTravel = 0;
  headerIgnoreScrollUntil = performance.now() + 520;
}

function handleHeaderScroll() {
  if (!heroHeader || document.body.classList.contains('non-home-page')) {
    headerPreviousY = window.scrollY;
    headerDirectionTravel = 0;
    return;
  }
  const y = window.scrollY;
  const delta = y - headerPreviousY;
  headerPreviousY = y;
  if (performance.now() < headerIgnoreScrollUntil) return;
  if (y <= 44) {
    headerDirectionTravel = 0;
    animateHeaderTo(0);
    return;
  }
  if (Math.abs(delta) < 1.25) return;
  if (delta > 0) {
    headerDirectionTravel = Math.max(0, headerDirectionTravel) + delta;
    if (y >= HEADER_COLLAPSE_START_Y && headerDirectionTravel >= HEADER_DOWN_THRESHOLD && headerTarget !== 1) {
      headerDirectionTravel = 0;
      animateHeaderTo(1);
    }
  } else {
    headerDirectionTravel = Math.min(0, headerDirectionTravel) + delta;
    if (headerDirectionTravel <= -HEADER_UP_THRESHOLD && headerTarget !== 0) {
      headerDirectionTravel = 0;
      animateHeaderTo(0);
    }
  }
}

measureHeaderHeights();
headerProgress = window.scrollY > HEADER_COLLAPSE_START_Y ? 1 : 0;
headerTarget = headerProgress;
applyHeaderProgress(headerProgress);
headerPreviousY = window.scrollY;
window.addEventListener('scroll', handleHeaderScroll, { passive: true });
window.addEventListener('resize', () => {
  const wasCollapsed = headerTarget === 1;
  measureHeaderHeights();
  applyHeaderProgress(headerProgress);
  animateHeaderTo(wasCollapsed ? 1 : 0);
}, { passive: true });
$$('[data-goto]').forEach((button) => button.onclick = () => switchPage(button.dataset.goto));
$('#prevMonth').onclick = () => {
  const previousLayout = captureCalendarLayout();
  currentMonth.setMonth(currentMonth.getMonth() - 1);
  renderCalendar({ previousLayout, direction: -1, animateContext: true });
};
$('#nextMonth').onclick = () => {
  const previousLayout = captureCalendarLayout();
  currentMonth.setMonth(currentMonth.getMonth() + 1);
  renderCalendar({ previousLayout, direction: 1, animateContext: true });
};

function activeCategories() {
  const base = currentKind === 'event' ? eventCategories : currentKind === 'income' ? incomeCategories : paymentCategories;
  return [...base, ...customCategories.filter((category) => category.scope === currentKind || category.scope === 'all')];
}
function renderCategoryOptions(filter = '') {
  const options = activeCategories().filter((category) => category.name.toLowerCase().includes(filter.toLowerCase()));
  const selectedName = $('#entryForm').elements.category.value;
  const html = options.map((category) => `<button type="button" class="category-option ${selectedName === category.name ? 'selected' : ''}" data-category="${esc(category.name)}" data-emoji="${esc(category.emoji)}"><span>${esc(category.emoji)}</span><b>${esc(category.name)}</b>${selectedName === category.name ? '<i>✓</i>' : ''}</button>`).join('');
  const create = currentKind !== 'event' && 'crear categoría'.includes(filter.toLowerCase()) || currentKind !== 'event' && !filter;
  $('#categoryOptions').innerHTML = html + (create ? '<button type="button" class="category-option create-category" data-custom-category="true"><span>＋</span><b>Crear categoría personalizada</b></button>' : '');
  $('#categoryOptions').querySelectorAll('[data-category]').forEach((button) => button.onclick = () => button.dataset.category === 'Otros' ? showCustomCategory() : selectCategory(button.dataset.category, button.dataset.emoji));
  $('#categoryOptions').querySelector('[data-custom-category]')?.addEventListener('click', showCustomCategory);
  $('#categoryOptions').classList.toggle('has-results', options.length > 0 || create);
}
function selectCategory(name, emoji) {
  const form = $('#entryForm');
  form.elements.category.value = name;
  form.elements.categoryEmoji.value = emoji || '✨';
  $('#categorySearch').value = '';
  $('#categorySearch').placeholder = 'Buscar categoría';
  $('#categorySearchWrap').hidden = true;
  $('#categoryOptions').hidden = true;
  $('#customCategoryFields').hidden = true;
  $('#customCategoryName').required = false;
  $('#categorySelected').innerHTML = `<span>${esc(emoji || '🏷️')} ${esc(name)}</span><button type="button" class="change-category-btn">Cambiar</button>`;
  $('#categorySelected').hidden = false;
  $('#categorySelected').querySelector('button').onclick = openCategoryPicker;
  renderCategoryOptions();
}
function openCategoryPicker() {
  $('#categorySelected').hidden = true;
  $('#categorySearchWrap').hidden = false;
  $('#categoryOptions').hidden = false;
  $('#categorySearch').value = '';
  $('#categorySearch').placeholder = 'Buscar categoría';
  $('#categorySearch').focus();
  renderCategoryOptions();
}
function showCustomCategory() {
  $('#categorySearchWrap').hidden = true;
  $('#categoryOptions').hidden = true;
  $('#entryForm').elements.category.value = '';
  $('#entryForm').elements.categoryEmoji.value = '';
  $('#customCategoryName').value = '';
  $('#customCategoryEmoji').value = '✨';
  $('#customCategoryFields').hidden = false;
  $('#customCategoryName').required = true;
  $('#customCategoryName').focus();
  $('#categorySelected').hidden = true;
  $('#categorySearch').value = '';
  $('#categorySearch').placeholder = 'Buscar una categoría';
}
function prepareCategory(item = null) {
  const form = $('#entryForm');
  form.elements.category.value = '';
  form.elements.categoryEmoji.value = '';
  $('#categorySearch').value = '';
  $('#categorySearch').placeholder = 'Buscar categoría';
  $('#customCategoryFields').hidden = true;
  $('#customCategoryName').required = false;
  $('#customCategoryName').value = '';
  $('#customCategoryEmoji').value = '✨';
  $('#categorySelected').hidden = true;
  $('#categorySearchWrap').hidden = false;
  $('#categoryOptions').hidden = false;
  if (item?.category) selectCategory(item.category, item.categoryEmoji || categoryEmoji(item));
  else renderCategoryOptions();
}
$('#categorySearch').addEventListener('input', (event) => renderCategoryOptions(event.target.value.trim()));
$('#customCategoryName').addEventListener('input', (event) => {
  $('#entryForm').elements.category.value = event.target.value.trim();
  $('#entryForm').elements.categoryEmoji.value = $('#customCategoryEmoji').value || '✨';
});
$('#customCategoryEmoji').addEventListener('input', (event) => {
  $('#entryForm').elements.categoryEmoji.value = event.target.value || '✨';
});

function setKind(kind) {
  currentKind = kind;
  $$('.type-option').forEach((button) => button.classList.toggle('selected', button.dataset.kind === kind));
  const isEvent = kind === 'event';
  const isMoney = kind === 'payment' || kind === 'income';
  $('#dialogTitle').textContent = editingId ? `Editar ${entryType({ kind }).toLowerCase()}` : kind === 'payment' ? 'Añadir pago' : kind === 'income' ? 'Añadir ingreso' : 'Añadir evento';
  $('#moneyFields').hidden = !isMoney;
  $('#amountInput').required = isMoney;
  $('#amountInput').disabled = !isMoney;
  $('#paymentOptions').hidden = kind !== 'payment';
  $('#eventOptions').hidden = !isEvent;
  $('#allDay').checked = isEvent ? $('#allDay').checked : true;
  $('#eventTimeField').hidden = !isEvent || $('#allDay').checked;
  $('#eventOptions .event-time-grid').classList.toggle('all-day', $('#allDay').checked);
  $('#categoryField').hidden = false;
  $('#categorySearch').placeholder = 'Buscar categoría';
  prepareCategory();
}
$$('.type-option').forEach((button) => button.onclick = () => setKind(button.dataset.kind));
$('#recurring').addEventListener('change', () => { $('#recurrenceDetails').hidden = !$('#recurring').checked; });
$('#allDay').addEventListener('change', () => { $('#eventTimeField').hidden = $('#allDay').checked; $('#eventOptions .event-time-grid').classList.toggle('all-day', $('#allDay').checked); });

function showDialog(id = null) {
  editingId = id;
  const form = $('#entryForm');
  form.reset();
  $('#customCategoryFields').hidden = true;
  $('#recurrenceDetails').hidden = true;
  $('#recurring').checked = false;
  $('#allDay').checked = true;
  $('#eventTimeField').hidden = true;
  $('#amountInput').disabled = false;
  $('#moneyFields').hidden = false;
  $('#paymentOptions').hidden = false;
  $('#eventOptions').hidden = true;
  const item = id ? entries.find((entry) => entry.id === id) : null;
  if (item) {
    setKind(item.kind === 'reminder' ? 'event' : item.kind);
    form.elements.title.value = item.title || '';
    form.elements.date.value = item.date || dateKey(selected);
    form.elements.amount.value = item.amountPending ? '' : item.amount ?? '';
    form.elements.time.value = item.time || '';
    $('#allDay').checked = item.allDay ?? !item.time;
    $('#eventTimeField').hidden = item.kind !== 'event' || $('#allDay').checked;
    $('#eventOptions .event-time-grid').classList.toggle('all-day', $('#allDay').checked);
    form.elements.eventReminder.value = String(item.reminderMinutes || 0);
    form.elements.recurring.checked = item.kind === 'payment' && item.recurrence === 'monthly';
    $('#recurrenceDetails').hidden = !form.elements.recurring.checked;
    form.elements.monthRule.value = item.monthRule || 'same-day';
    form.elements.amountMode.value = item.amountMode || 'fixed';
    $('#variableHelp').hidden = form.elements.amountMode.value !== 'variable';
    prepareCategory(item);
  } else {
    form.elements.date.value = dateKey(selected);
    setKind('payment');
    form.elements.allDay.checked = true;
    form.elements.monthRule.value = 'same-day';
    form.elements.amountMode.value = 'fixed';
  }
  openDialogSmooth($('#entryDialog'));
}
$('#addOpen').onclick = () => showDialog();
$('#floatingAdd').onclick = () => showDialog();
$('#closeDialog').onclick = () => closeDialogSmooth($('#entryDialog'));
$('#amountMode').addEventListener('change', () => { $('#variableHelp').hidden = $('#amountMode').value !== 'variable'; });

function nextMonthlyDate(date, rule, anchorDay, offset) {
  const start = new Date(`${date}T12:00:00`);
  const targetMonth = start.getMonth() + offset;
  const year = start.getFullYear() + Math.floor(targetMonth / 12);
  const month = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const day = rule === 'month-end' ? lastDay : Math.min(anchorDay, lastDay);
  return dateKey(new Date(year, month, day));
}
function commitCustomCategory(name, emoji) {
  const cleanName = name.trim();
  if (!cleanName) return;
  const scope = currentKind;
  const existing = customCategories.find((category) => category.name.toLowerCase() === cleanName.toLowerCase() && category.scope === scope);
  if (existing) existing.emoji = emoji || existing.emoji || '✨';
  else customCategories.push({ name: cleanName, emoji: emoji || '✨', scope });
}
function updateSeriesFuture(root, changes, previousRootDate = root.date) {
  if (!root.seriesId) return;
  const previousStart = new Date(`${previousRootDate}T12:00:00`);
  const newStart = new Date(`${root.date}T12:00:00`);
  for (const item of entries) {
    if (item.seriesId !== root.seriesId || item.id === root.id || item.date <= previousRootDate) continue;
    const itemDate = new Date(`${item.date}T12:00:00`);
    const monthOffset = (itemDate.getFullYear() - previousStart.getFullYear()) * 12 + (itemDate.getMonth() - previousStart.getMonth());
    item.date = recurringDate(root, newStart.getFullYear(), newStart.getMonth() + monthOffset);
    if (changes.title !== undefined) item.title = changes.title;
    if (changes.category !== undefined) item.category = changes.category;
    if (changes.categoryEmoji !== undefined) item.categoryEmoji = changes.categoryEmoji;
    if (root.amountMode === 'fixed' && changes.amount !== undefined && !item.amountManuallyEdited) {
      item.amount = changes.amount;
      item.amountPending = false;
    }
    if (changes.amountMode !== undefined) {
      item.amountMode = changes.amountMode;
      if (changes.amountMode === 'variable' && !item.amountManuallyEdited) {
        item.amount = 0;
        item.amountPending = true;
      }
      if (changes.amountMode === 'fixed' && !item.amountManuallyEdited) {
        item.amount = Number(changes.amount || 0);
        item.amountPending = false;
      }
    }
    if (changes.monthRule !== undefined) item.monthRule = changes.monthRule;
  }
}

$('#entryForm').onsubmit = (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const date = values.get('date');
  const title = String(values.get('title') || '').trim();
  const amount = Number(values.get('amount') || 0);
  const isRecurring = currentKind === 'payment' && values.get('recurring') === 'on';
  let category = String(values.get('category') || '').trim();
  let emoji = String(values.get('categoryEmoji') || '');

  if ($('#customCategoryFields').hidden === false) {
    category = $('#customCategoryName').value.trim();
    emoji = $('#customCategoryEmoji').value.trim() || '✨';
    if (!category) { $('#customCategoryName').focus(); toast('Escribe el nombre de la categoría'); return; }
    commitCustomCategory(category, emoji);
  }
  if (!category) { toast('Selecciona una categoría'); return; }
  if (currentKind === 'payment' && isRecurring && values.get('monthRule') === 'month-end') {
    // La regla de fin de mes se conserva explícitamente para los meses cortos.
  }

  const data = {
    title,
    date,
    kind: currentKind,
    category,
    categoryEmoji: emoji || categoryEmoji({ kind: currentKind, category }),
    amount: currentKind === 'payment' || currentKind === 'income' ? amount : 0,
    time: currentKind === 'event' && values.get('allDay') !== 'on' ? (values.get('time') || '') : '',
    allDay: currentKind === 'event' ? values.get('allDay') === 'on' : false,
    reminderMinutes: currentKind === 'event' ? Number(values.get('eventReminder') || 0) : 0
  };
  if (currentKind === 'event' && !data.allDay && !data.time) { toast('Indica la hora del evento o marca Todo el día'); return; }

  if (editingId) {
    const old = entries.find((entry) => entry.id === editingId);
    if (old) {
      const wasRoot = old.kind === 'payment' && old.recurrence === 'monthly' && !old.autoGenerated;
      const previousDate = old.date;
      const previousSeriesId = old.seriesId;
      Object.assign(old, data);
      if (old.kind === 'payment') {
        old.recurrence = isRecurring ? 'monthly' : null;
        old.amountMode = isRecurring ? values.get('amountMode') : null;
        old.monthRule = isRecurring ? values.get('monthRule') : null;
        old.anchorDay = new Date(`${date}T12:00:00`).getDate();
        if (isRecurring && !old.seriesId) old.seriesId = `series_${old.id}`;
        if (!isRecurring && !old.autoGenerated) {
          if (previousSeriesId) entries = entries.filter((entry) => entry.seriesId !== previousSeriesId || entry.id === old.id);
          old.seriesId = null;
        }
        if (old.autoGenerated) {
          old.amountManuallyEdited = true;
          old.amountPending = false;
          old.recurrence = null;
        }
        if (wasRoot && isRecurring) updateSeriesFuture(old, { title, category, categoryEmoji: old.categoryEmoji, amount, amountMode: old.amountMode, monthRule: old.monthRule }, previousDate);
      } else {
        old.recurrence = null;
        old.seriesId = null;
      }
    }
  } else {
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const item = { id, ...data, paid: false };
    if (isRecurring) {
      item.recurrence = 'monthly';
      item.seriesId = `series_${id}`;
      item.amountMode = values.get('amountMode') || 'fixed';
      item.monthRule = values.get('monthRule') || 'same-day';
      item.anchorDay = new Date(`${date}T12:00:00`).getDate();
    }
    entries.push(item);
  }

  selected = new Date(`${date}T12:00:00`);
  currentMonth = new Date(selected.getFullYear(), selected.getMonth(), 1);
  if ($('#eventExpansionDialog')?.open) expansionDate = date;
  ensureRecurring();
  save();
  closeDialogSmooth($('#entryDialog'), () => {
    if ($('#eventExpansionDialog')?.open) refreshEventExpansion();
    else switchPage(currentKind === 'event' ? 'calendar' : 'home');
  });
  toast(editingId ? 'Registro actualizado' : 'Registro guardado');
};

/* Cierra el detalle con el viaje inverso; si no hay origen compartido, conserva el cierre normal. */
function closeDetailWithSharedTransition(afterClose = () => {}) {
  const dialog = $('#detailDialog');
  const hasSharedOrigin = sharedElementStates.has(dialog);
  reverseSharedElementTransition(dialog, () => {
    if (hasSharedOrigin) closeDialogSmooth(dialog, afterClose, 0);
    else closeDialogSmooth(dialog, afterClose);
  });
}

/* Detalle Liquid Glass: toque abre; doble toque permite editar. */
function showDetail(id, sourceElement = null) {
  const item = entries.find(entry => entry.id === id); if (!item) return;
  const isMoney = item.kind === 'payment' || item.kind === 'income';
  $('#detailTitle').textContent = item.title;
  $('#detailBody').innerHTML = `<div class="detail-icon">${esc(entryIcon(item))}</div><p class="detail-type">${entryType(item)} · ${esc(item.category || 'Sin categoría')}</p><strong class="detail-amount">${isMoney ? money(item.amount) : fmt(item.date,{day:'numeric',month:'long',year:'numeric'})}</strong><div class="detail-meta"><span>Fecha</span><b>${fmt(item.date,{day:'numeric',month:'long',year:'numeric'})}</b>${item.kind==='event'?`<span>Horario</span><b>${item.allDay||!item.time?'Todo el día':eventTimeLabel(item)}</b>`:''}${item.kind==='payment'?`<span>Estado</span><b>${item.paid?'Pagado':'Pendiente'}</b>${item.recurrence==='monthly'||item.autoGenerated?'<span>Frecuencia</span><b>Mensual</b>':''}`:''}</div>`;
  $('#detailEdit').onclick=()=> closeDetailWithSharedTransition(() => showDialog(id));
  $('#detailDelete').onclick=()=> closeDetailWithSharedTransition(() => { const button=document.createElement('button'); button.dataset.delete=id; document.body.append(button); button.click(); button.remove(); });
  openDialogSmooth($('#detailDialog'));
  if (sourceElement) startSharedElementTransition(sourceElement, $('#detailDialog'));
}
let pendingMovementActivation = null;
function activateMovementCard(cardEl) {
  if (cardEl.closest('#eventExpansionList')) expandEventItem(cardEl.dataset.open, cardEl);
  else showDetail(cardEl.dataset.open, cardEl);
}
function clearPendingMovementActivation(activate = false) {
  if (!pendingMovementActivation) return;
  clearTimeout(pendingMovementActivation.timer);
  const pending = pendingMovementActivation;
  pendingMovementActivation = null;
  if (activate) pending.activate();
}
document.addEventListener('click', event => {
  const cardEl = event.target.closest('.movement-card[data-open]');
  if (!cardEl || event.target.closest('button')) return;
  if (pendingMovementActivation) {
    if (pendingMovementActivation.card === cardEl) {
      // Espera el dblclick nativo; en táctiles sin dblclick, recupera la acción simple.
      const activateAgain = pendingMovementActivation.activate;
      clearPendingMovementActivation(false);
      pendingMovementActivation = {
        card: cardEl,
        activate: activateAgain,
        timer: setTimeout(() => {
          if (pendingMovementActivation?.card === cardEl) clearPendingMovementActivation(true);
        }, 90)
      };
      return;
    }
    clearPendingMovementActivation(true);
  }
  const activate = () => activateMovementCard(cardEl);
  pendingMovementActivation = {
    card: cardEl,
    activate,
    timer: setTimeout(() => {
      if (pendingMovementActivation?.card === cardEl) clearPendingMovementActivation(true);
    }, 260)
  };
});
document.addEventListener('dblclick', event => {
  const cardEl = event.target.closest('.movement-card[data-open]');
  if (!cardEl || event.target.closest('button')) return;
  event.preventDefault();
  if (pendingMovementActivation?.card === cardEl) clearPendingMovementActivation(false);
  if (cardEl.closest('#eventExpansionList')) {
    closeEventExpansion(() => showDialog(cardEl.dataset.open));
    return;
  }
  showDialog(cardEl.dataset.open);
});
document.addEventListener('keydown', event => {
  const cardEl = event.target.closest('.movement-card[data-open]');
  if (!cardEl || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  if (cardEl.closest('#eventExpansionList')) expandEventItem(cardEl.dataset.open, cardEl);
  else showDetail(cardEl.dataset.open, cardEl);
});
$('#closeDetail').onclick=()=>closeDetailWithSharedTransition();

/* Acciones de tarjetas: pago, edición y eliminación. */
document.addEventListener('click', async (event) => {
  const toggle = event.target.closest('[data-toggle]');
  const edit = event.target.closest('[data-edit]');
  const remove = event.target.closest('[data-delete]');
  if (toggle) {
    const item = entries.find((entry) => entry.id === toggle.dataset.toggle);
    if (item) { item.paid = !item.paid; save(); toast(item.paid ? 'Pago marcado como realizado' : 'Pago actualizado'); }
  }
  if (edit) showDialog(edit.dataset.edit);
  if (remove) {
    const item = entries.find((entry) => entry.id === remove.dataset.delete);
    if (!item) return;
    const isRoot = item.kind === 'payment' && item.recurrence === 'monthly' && !item.autoGenerated && item.seriesId;
    const message = isRoot ? `"${item.title}" tiene pagos mensuales programados. ¿Eliminar toda la serie?` : `¿Eliminar "${item.title}"?`;
    if (await appConfirm(message, { title: 'Eliminar registro', acceptLabel: 'Eliminar', danger: true })) {
      entries = isRoot ? entries.filter((entry) => entry.seriesId !== item.seriesId) : entries.filter((entry) => entry.id !== item.id);
      save();
      toast(isRoot ? 'Serie eliminada' : 'Registro eliminado');
    }
  }
});
$('#movementSearch')?.addEventListener('input', (event) => { searchTerm = event.target.value.trim().toLowerCase(); renderHome(); });

function setTheme(theme) {
  localStorage.setItem('cronifin.theme', theme);
  const dark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('dark', dark);
  updateThemeButtons();
}
function updateThemeButtons() {
  const theme = localStorage.getItem('cronifin.theme') || 'light';
  const isDark = theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const toggle = $('#nightModeToggle');
  if (toggle) {
    toggle.setAttribute('aria-checked', String(isDark));
    toggle.classList.toggle('is-on', isDark);
    toggle.setAttribute('aria-label', isDark ? 'Desactivar modo noche' : 'Activar modo noche');
  }
}
$('#nightModeToggle')?.addEventListener('click', () => {
  const isDark = document.body.classList.contains('dark');
  setTheme(isDark ? 'light' : 'dark');
});
setTheme(localStorage.getItem('cronifin.theme') || 'light');

$('#export').onclick = () => {
  const blob = new Blob([JSON.stringify({ app: 'Cronifin', version: '2.1', entries, customCategories }, null, 2)], { type: 'application/json' });
  download(blob, 'cronifin-respaldo.json');
  toast('Respaldo descargado');
};
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.entries)) throw new Error('Formato inválido');
    if (!(await appConfirm(`Se importarán ${data.entries.length} movimientos. ¿Continuar?`, { title: 'Importar respaldo', acceptLabel: 'Importar' }))) { event.target.value = ''; return; }
    entries = data.entries;
    customCategories = Array.isArray(data.customCategories) ? data.customCategories : customCategories;
    migrateLegacyData();
    ensureRecurring();
    save();
    toast('Respaldo restaurado correctamente');
  } catch {
    await appNotice('No se pudo importar el respaldo. Verifica que sea un archivo JSON de Cronifin.', 'No se pudo importar');
  }
  event.target.value = '';
};

function icsEscape(value) { return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
function toICSDate(date, time = '') {
  const compact = date.replaceAll('-', '');
  return time ? `${compact}T${time.replace(':', '')}00` : compact;
}
$('#calendarExport').onclick = () => {
  const activities = entries.filter((item) => item.date);
  if (!activities.length) { toast('No tienes actividades para exportar'); return; }
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cronifin//ES', 'CALSCALE:GREGORIAN'];
  for (const item of activities) {
    const timed = item.kind === 'event' && !item.allDay && item.time;
    const start = toICSDate(item.date, timed ? item.time : '');
    const end = timed ? (() => { const date = new Date(`${item.date}T${item.time}:00`); date.setMinutes(date.getMinutes() + 60); return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`; })() : (() => { const date = new Date(`${item.date}T12:00:00`); date.setDate(date.getDate() + 1); return dateKey(date).replaceAll('-', ''); })();
    lines.push('BEGIN:VEVENT', `UID:${icsEscape(item.id)}@cronifin`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}Z`);
    lines.push(timed ? `DTSTART:${start}` : `DTSTART;VALUE=DATE:${start}`, timed ? `DTEND:${end}` : `DTEND;VALUE=DATE:${start}`);
    lines.push(`SUMMARY:${icsEscape(item.title)}`, `DESCRIPTION:${icsEscape(`${entryType(item)} · ${item.category || ''}${item.amount ? ` · ${money(item.amount)}` : ''}`)}`);
    const alertMinutes = item.kind === 'event' ? Number(item.reminderMinutes || 0) : item.kind === 'payment' ? 1440 : 0;
    if (alertMinutes > 0) {
      lines.push('BEGIN:VALARM', `TRIGGER:-PT${alertMinutes}M`, 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(item.title)}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  download(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }), 'cronifin-calendario.ics');
  toast('Calendario exportado con avisos configurados');
};
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let toastTimer;
function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('show'), 2400);
}
$('#alertsBtn').onclick = () => { switchPage('settings'); toast('Los avisos push se activarán en la siguiente configuración'); };

(() => {
  const nav = $('.bottom-nav');
  const active = $('.nav-item.active');
  if (nav && active) nav.style.setProperty('--active-index', String($$('.nav-item').indexOf(active)));
})();
const hour = new Date().getHours();
$('#greeting').textContent = (hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches') + ' 👋';
requestAnimationFrame(() => { measureHeaderHeights(); applyHeaderProgress(headerProgress); });

migrateLegacyData();
ensureRecurring();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
render();
