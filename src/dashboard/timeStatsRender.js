export const renderTimeStats = (host, stats) => {
  if (!host) return;
  const metrics = [
    ['Praca', stats.work, ''],
    ['Jazda', stats.drive, ''],
    [stats.monthly ? 'Rozliczone · zlecenia' : 'Fakturowane · ewidencja', stats.billed, ' metric--billed'],
    ['Nadgodziny', stats.over, ''],
    ['Absorpcja', stats.absorption, ' metric--accent'],
  ];
  host.innerHTML = `<div class="metrics-grid">
    ${metrics.map(([label, value, metricClass], i) => `
      <div class="metric${metricClass}">
        <div class="label">${label}</div>
        <div class="value num">${value.toFixed(1).replace('.', ',')}${i === 4 ? '%' : ' h'}</div>
        ${i === 4 ? `<small class="norm-detail">${stats.billed.toLocaleString('pl-PL')} / ${stats.norm} h</small>` : ''}
      </div>
    `).join('')}
  </div>`;
};
