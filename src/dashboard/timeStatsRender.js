import { hours, num } from '../components/ui.js';
export function renderTimeStats(host, stats) {
  const pct = stats.absorption.toFixed(1).replace('.', ',') + '%';
  const metrics = [
    [stats.monthly ? 'Wyfakturowane' : 'Fakturowane · ewidencja', stats.billed],
    ['Praca', stats.work],
    ['Jazda', stats.drive],
    ['Nadgodziny', stats.over]
  ];
  host.innerHTML =
    metrics.map(([label, value]) => `<div>${label}<strong>${hours(value)}</strong></div>`).join('') +
    `<div class="svc-gauge"><svg viewBox="0 0 100 100" aria-label="Absorpcja ${pct}">
      <circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${Math.min(100, stats.absorption)} 100"/>
      <text x="50" y="56" text-anchor="middle" font-size="${pct.length > 6 ? 14 : 18}">${pct}</text></svg>
      <span>Absorpcja<small>${num(stats.billed)} / ${hours(stats.norm)}</small></span></div>`;
}
