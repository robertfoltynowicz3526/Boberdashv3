import { dateKey, monthDays, weekday } from '../calendar/workCalendar.js';
import { monthName, shiftMonth } from './serviceModel.js';
import { hours, icon } from './ui.js';

const selector = 'input[type=date],input[type=month]';
const today = () => dateKey(new Date());
const valid = (input, key) => (!input.min || key >= input.min) && (!input.max || key <= input.max);
export function setPeriod(input, key) {
  input.value = key;
  for (const name of ['input', 'change']) input.dispatchEvent(new Event(name, { bubbles: true }));
}

export function mountPickers(getInvoices) {
  const dialog = document.createElement('dialog');
  dialog.className = 'svc-picker';
  dialog.setAttribute('aria-labelledby', 'picker-label');
  document.body.append(dialog);
  let input, month, cursor, invoices;
  function choose(key) {
    if (key && !valid(input, key)) return;
    dialog.close();
    setPeriod(input, key);
  }
  function draw() {
    const current = today().slice(0, month ? 7 : 10);
    const year = cursor.slice(0, 4);
    const keys = month
      ? Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0'))
      : monthDays(cursor);
    const manual = month
      ? ''
      : '<form><label>Data <input aria-label="Wpisz datę" placeholder="DD.MM.RRRR" required></label><button>Wybierz</button></form>';
    dialog.innerHTML = `<section><div class="svc-head"><button aria-label="Wstecz" data-step="-1">${icon('left')}</button>
      <strong id="picker-label">${month ? year : monthName(cursor)}</strong>
      <button aria-label="Dalej" data-step="1">${icon('right')}</button></div>
      <div class="${month ? 'pick-month' : 'pick-day'}">${month ? '' : ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'].map((d) => '<small>' + d + '</small>').join('')}
      ${keys
        .map((key, i) => {
          const label = month ? monthName(key).split(' ')[0] : Number(key.slice(-2));
          const count = invoices ? '<small>' + hours(invoices.get(key)?.invoicedHours ?? 0) + '</small>' : '';
          return `<button data-key="${key}" aria-pressed="${input.value === key}" ${current === key ? 'aria-current="date"' : ''}
          ${!valid(input, key) ? 'disabled' : ''} style="grid-column-start:${!month && !i ? weekday(key) || 7 : 'auto'}">${label}${count}</button>`;
        })
        .join('')}</div>${manual}
      <footer>${input.required ? '' : '<button data-key="">Wyczyść</button>'}
      <button data-key="${current}" ${valid(input, current) ? '' : 'disabled'}>${month ? 'Bieżący miesiąc' : 'Dzisiaj'}</button>
      <button data-cancel>Zamknij</button></footer></section>`;
    const form = dialog.querySelector('form');
    if (form) {
      const field = form.querySelector('input');
      field.value = input.value.split('-').reverse().join('.');
      field.oninput = () => field.setCustomValidity('');
      form.onsubmit = (e) => {
        e.preventDefault();
        const raw = field.value.trim();
        const key = raw.includes('.') ? raw.split('.').reverse().join('-') : raw;
        const test = input.cloneNode();
        test.value = key;
        if (!test.value || !valid(input, key) || !test.validity.valid) {
          field.setCustomValidity('Wpisz poprawną datę w dozwolonym zakresie.');
          field.reportValidity();
          return;
        }
        choose(key);
      };
    }
  }
  function open(el) {
    if (el.disabled || el.readOnly || dialog.open) return;
    input = el;
    month = input.type === 'month';
    cursor = (input.value || today()).slice(0, 7);
    invoices = month && (el.closest('#zlecenia') || el.id.includes('billing-month')) ? getInvoices() : null;
    draw();
    dialog.showModal();
    const initial =
      dialog.querySelector('[aria-pressed=true]:enabled') ||
      dialog.querySelector('[aria-current=date]:enabled') ||
      dialog.querySelector('button[data-key]:enabled');
    initial?.focus();
  }
  dialog.onclick = (e) => {
    const button = e.target.closest('button');
    if (e.target === dialog || button?.hasAttribute('data-cancel')) dialog.close();
    else if (button?.dataset.step) {
      const next = shiftMonth(cursor, Number(button.dataset.step) * (month ? 12 : 1));
      if (!/^\d{4}-\d{2}$/.test(next) || next.startsWith('0000')) return;
      cursor = next;
      draw();
      dialog.querySelector('[data-step="' + button.dataset.step + '"]').focus();
    } else if (button?.hasAttribute('data-key')) choose(button.dataset.key);
  };
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    const jump = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: month ? -3 : -7, ArrowDown: month ? 3 : 7 }[e.key];
    const keys = [...dialog.querySelectorAll('section>div:not(.svc-head) button')];
    if (jump && keys.includes(e.target)) {
      e.preventDefault();
      keys[keys.indexOf(e.target) + jump]?.focus();
    }
  };
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.matches(selector)) {
        e.preventDefault();
        open(e.target);
      }
      const el = e.target.closest('[data-pick]');
      if (el) open(document.getElementById(el.dataset.pick));
    },
    true
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.target.matches(selector) &&
        (['Enter', ' ', 'F4'].includes(e.key) || (e.altKey && e.key === 'ArrowDown'))
      ) {
        e.preventDefault();
        open(e.target);
      }
    },
    true
  );
}
