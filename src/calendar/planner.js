import { dateKey, monthDays, weekday } from './workCalendar.js';
import { canPlan, changeDay, planDates, planPayload, selectDays, totalDays } from './leave.js';

const format = value => value.toLocaleString('pl-PL');
const label = day => day.split('-').reverse().join('.');
const byId = id => document.getElementById(id);

export function mountPlanner({ status, preview, save, remove, year }) {
  const dialog = byId('leave-dialog');
  const grid = byId('leave-grid');
  const list = byId('leave-selection');
  const submit = byId('planned-leave-submit');
  const note = byId('planned-leave-note');
  const type = byId('planned-leave-type');
  const warning = byId('leave-warning');
  let selection, editing, cursor, anchor, range, version = 0;
  let saving = false;

  function open(plan = null, day = '', preselect = true) {
    editing = plan;
    selection = plan ? planDates(plan, status) : new Map();
    const today = new Date();
    const initial = day || selection.keys().next().value;
    cursor = initial ? new Date(initial + 'T12:00:00') : new Date(year(), year() === today.getFullYear() ? today.getMonth() : 0, 1);
    cursor.setDate(1);
    range = !plan;
    anchor = null;
    if (preselect && day && !plan && canPlan(day, status)) {
      selection.set(day, 1);
      anchor = day;
    }
    byId('leave-heading').textContent = editing ? 'Edytuj urlop' : 'Zaplanuj urlop';
    note.value = plan?.note || '';
    type.value = plan?.type || 'Urlop planowany';
    type.parentElement.hidden = !plan;
    dialog.showModal();
    render();
    if (day && plan) list.querySelector('[data-day="' + day + '"]')?.focus();
  }

  async function render() {
    const request = ++version;
    byId('leave-month').textContent = cursor.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
    byId('leave-range').setAttribute('aria-pressed', String(range));
    byId('leave-single').setAttribute('aria-pressed', String(!range));
    byId('leave-hint').textContent = range ? (anchor ? 'Wybierz koniec zakresu' : 'Wybierz początek zakresu') : 'Kliknij dzień, aby go dodać lub usunąć';
    const days = monthDays(dateKey(cursor).slice(0, 7));
    grid.replaceChildren();
    days.forEach((day, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.date = day;
      button.disabled = !canPlan(day, status) && !selection.has(day);
      button.setAttribute('aria-label', label(day));
      button.setAttribute('aria-pressed', String(selection.has(day)));
      button.textContent = Number(day.slice(-2)) + (selection.get(day) === 0.5 ? '½' : '');
      if (!index) button.style.gridColumnStart = (weekday(day) || 7);
      button.onclick = () => {
        if (range && anchor) {
          selection = selectDays(selection, anchor, day, status);
          anchor = null;
        } else if (range) {
          selection = new Map([[day, 1]]);
          anchor = day;
        } else {
          selection = changeDay(selection, day, selection.has(day) ? 0 : 1);
        }
        render();
      };
      grid.append(button);
    });
    list.replaceChildren();
    for (const [day, value] of [...selection].sort()) {
      const row = document.createElement('div');
      row.textContent = label(day);
      const half = document.createElement('button');
      half.type = 'button';
      half.dataset.day = day;
      half.textContent = value === 1 ? '1 dzień' : '0,5 dnia';
      half.setAttribute('aria-label', label(day) + ' · zmień wymiar');
      half.onclick = () => {
        selection = changeDay(selection, day, value === 1 ? 0.5 : 1);
        render();
      };
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = '×';
      drop.setAttribute('aria-label', 'Usuń ' + label(day));
      drop.onclick = () => {
        selection = changeDay(selection, day, 0);
        anchor = null;
        render();
      };
      row.append(half, drop);
      list.append(row);
    }
    const count = totalDays(selection);
    byId('leave-count').textContent = 'Wybrano: ' + format(count) + (count === 1 ? ' dzień' : ' dni');
    submit.disabled = true;
    warning.textContent = '';
    byId('leave-after').textContent = '';
    if (!selection.size) return;
    try {
      const result = await preview(selection, editing);
      if (request !== version) return;
      byId('leave-after').textContent = 'Pozostanie po zaplanowaniu: ' + result.balances.map(({ year, remaining }) =>
        (result.balances.length > 1 ? year + ' · ' : '') + format(remaining) + ' dni').join(' / ');
      warning.textContent = result.warning;
      submit.disabled = result.blocked || saving;
    } catch {
      if (request === version) warning.textContent = 'Nie udało się sprawdzić salda. Spróbuj ponownie.';
    }
  }

  byId('leave-range').onclick = () => { range = true; anchor = null; render(); };
  byId('leave-single').onclick = () => { range = false; anchor = null; render(); };
  byId('leave-clear').onclick = () => { selection.clear(); anchor = null; render(); };
  byId('leave-prev').onclick = () => { cursor.setMonth(cursor.getMonth() - 1); render(); };
  byId('leave-next').onclick = () => { cursor.setMonth(cursor.getMonth() + 1); render(); };
  byId('leave-close').onclick = () => dialog.close();
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.onkeydown = event => event.stopPropagation();
  byId('leave-form').onsubmit = async event => {
    event.preventDefault();
    if (saving || submit.disabled) return;
    saving = true;
    const fieldset = dialog.querySelector('fieldset');
    fieldset.disabled = true;
    try {
      const result = await preview(selection, editing);
      if (result.blocked) {
        warning.textContent = result.warning;
        return;
      }
      await save(editing, planPayload(selection, note.value, type.value.trim() || 'Urlop planowany'));
      dialog.close();
    } catch {
      warning.textContent = 'Zapis nie powiódł się. Sprawdź plan i spróbuj ponownie.';
    } finally {
      saving = false;
      fieldset.disabled = false;
    }
  };

  function renderPlans(rows) {
    const host = byId('planned-leave-list');
    host.replaceChildren();
    if (!rows.length) host.textContent = 'Brak planów na ten rok.';
    for (const { plan, days, count } of rows) {
      const row = document.createElement('div');
      row.className = 'plan-row';
      const dates = document.createElement('details');
      const caption = document.createElement('summary');
      caption.textContent = days.length === 1 ? label(days[0])
        : label(days[0]) + (plan.dates ? ' … ' : ' – ') + label(days.at(-1));
      dates.append(caption);
      for (const day of days) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label(day) + ' · Edytuj';
        button.onclick = () => open(plan, day);
        dates.append(button);
      }
      const quantity = document.createElement('strong');
      quantity.textContent = format(count);
      const description = document.createElement('span');
      description.textContent = [plan.type === 'Urlop planowany' ? '' : plan.type, plan.note].filter(Boolean).join(' · ') || '—';
      const edit = document.createElement('button');
      edit.textContent = 'Edytuj';
      edit.onclick = () => open(plan);
      const del = document.createElement('button');
      del.textContent = 'Usuń';
      del.onclick = async () => {
        if (!confirm('Usunąć cały plan ze wszystkich lat?')) return;
        try { await remove(plan); } catch { alert('Nie udało się usunąć planu.'); }
      };
      row.append(dates, quantity, description, edit, del);
      host.append(row);
    }
  }
  return { open, renderPlans, refresh: () => { if (dialog.open) render(); } };
}
