import { icon, machineIcon, esc, hours, meter, num, pinButton } from './ui.js';
import { serviceYears } from './serviceModel.js';
import { formatMoney } from '../utils/moneyPrivacy.js';

const label = (key, month = 'short') =>
  key ? new Date(key + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month }) : 'Bez daty';

export function renderRecent(host, { rows, closed, count }, open) {
  document.querySelector('[data-orders=active]').textContent = 'Aktywne (' + count + ')';
  document
    .querySelectorAll('[data-orders]')
    .forEach((button) =>
      button.setAttribute('aria-pressed', String((button.dataset.orders === 'closed') === closed))
    );
  host.innerHTML = rows
    .map(
      (r) => `<li><button class="svc-order-row" data-id="${esc(r.id)}">
    ${machineIcon(r.machine)}<span><strong>${esc(r.machine)}</strong><small>${esc(r.client)}</small></span>
    <span>#${esc(r.number)}</span><time title="${esc(r.date)}">${label(r.date)}</time>
    <span>${hours(r.hours)}<small>${closed ? 'rozliczone' : 'z ewidencji'}</small></span>${icon('right')}
  </button></li>`
    )
    .join('');
  host.onclick = (e) => {
    const row = e.target.closest('button[data-id]');
    if (row) open(row.dataset.id);
  };
}
export function renderProgress(p) {
  const host = document.getElementById('svc-progress');
  host.innerHTML = `<span>${esc(p.period.label)}</span>
    <div><strong>${num(p.hours)}</strong>${p.target ? ' / ' + num(p.target) : ''} h <b>${Math.floor(p.percent)}%</b></div>
    <progress max="100" value="${p.percent}"></progress>
    ${p.target ? 'Do ' + p.nextThreshold.name + ' progu brakuje ' + hours(p.missingHours) : 'Najwyższy próg · ' + formatMoney(p.threshold.rate) + '/h'}`;
}

export function renderPins(notes, orders, preview, details) {
  const host = document.getElementById('dash-pins');
  host.innerHTML =
    notes
      .map((n) => {
        const order = orders.find((o) => o.id === n.linkedOrderId);
        return `<article>${pinButton(n)}<button data-note="${esc(n.id)}"><strong>${esc(n.title || 'Bez tytułu')}</strong>
      <span>${esc(n.preview)}</span></button>
      ${order ? '<button data-order="' + esc(order.id) + '">#' + esc(order.nrZlecenia || 'Zlecenie') + ' ' + icon('right') + '</button>' : ''}</article>`;
      })
      .join('') || '<span>Brak przypiętych notatek</span>';
  host.onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.note) preview(notes.find((n) => n.id === b.dataset.note));
    if (b?.dataset.order) details(b.dataset.order);
  };
}

export function renderTimeline(host, name, client, model) {
  document.getElementById('machine-history-title').innerHTML =
    `${machineIcon(name)}<span>${esc(name)}<small>Historia serwisowa · ${esc(client)}</small></span>`;
  host.innerHTML = `<div class="svc-totals">
    <span>${icon('list')} Zlecenia <b>${model.rows.length}</b></span>
    <span>${icon('clock')} <b>${hours(model.hours)}</b> fakturowanych</span>
    <span>${icon('gauge')} <b>${meter(model.meter)}</b></span></div>
    <div class="svc-filters"><input type="search" aria-label="Szukaj w historii" placeholder="Szukaj usterki, naprawy lub numeru">
    <select aria-label="Typ zlecenia"><option value="">Wszystkie typy</option>${model.types.map((t) => '<option>' + esc(t) + '</option>').join('')}</select></div>
    <div class="svc-years"></div>`;
  const search = host.querySelector('input'),
    filter = host.querySelector('select');
  const draw = () => {
    const years = serviceYears(model.rows, search.value, filter.value);
    host.querySelector('.svc-years').innerHTML =
      [...years]
        .map(
          ([year, rows], i) => `
      <details class="svc-year" ${i ? '' : 'open'}><summary>${esc(year)} <small>· ${rows.length}</small></summary>
        ${rows
          .map(
            (r) => `<details class="svc-repair">
          <summary><span><time>${label(r.date, 'long')}</time> · <b>#${esc(r.number)}</b></span>
            <span>${meter(r.meter)} · ${hours(r.hours)}</span>
            <strong>${esc(r.fault || 'Brak opisu usterki')}</strong>${icon('right')}</summary>
          <div class="svc-work">${icon('tool')} ${esc(r.repair || 'Brak opisu końcowego')}</div>
          <p>Klient · ${esc(r.client)}${r.parts ? '<br>Części · ' + esc(r.parts) : ''}${r.wz ? '<br>WZ · ' + esc(r.wz) : ''}</p>
          <footer><span>${esc(r.type)}</span>
            <button type="button" class="btn-szczegoly details-zlecenie-btn" data-id="${esc(r.id)}">Szczegóły</button>
            <button type="button" class="btn-edit edit-zlecenie-btn" data-id="${esc(r.id)}">Edytuj</button>
          </footer></details>`
          )
          .join('')}</details>`
        )
        .join('') || '<p>Brak pasujących napraw.</p>';
  };
  search.oninput = filter.onchange = draw;
  draw();
}
