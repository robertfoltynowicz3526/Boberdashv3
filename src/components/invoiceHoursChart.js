import { hours, icon, num } from './ui.js';
import { monthName } from './serviceModel.js';

const locative =
  'styczniu lutym marcu kwietniu maju czerwcu lipcu sierpniu wrześniu październiku listopadzie grudniu'.split(
    ' '
  );
const genitive =
  'stycznia lutego marca kwietnia maja czerwca lipca sierpnia września października listopada grudnia'.split(
    ' '
  );
export function chartHTML({ bars, delta, percent, previousIndex: i }) {
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
  const text = delta
    ? icon(direction) + hours(Math.abs(delta)) + (delta > 0 ? ' więcej' : ' mniej') + ' niż w ' + locative[i]
    : 'Bez zmian względem ' + genitive[i];
  const tip =
    percent === null
      ? ''
      : `tabindex="0" data-tip="${percent > 0 ? '+' : ''}${num(percent)}%" aria-label="Zmiana o ${num(percent)}%"`;
  return `<h3>Wyfakturowane · 3 miesiące</h3>
    <div class="svc-bars">${bars
      .map(
        (b) => `<div aria-label="${monthName(b.month)}">
    <strong>${hours(b.hours)}</strong><i style="height:${b.height}%"></i>
    <span>${monthName(b.month).slice(0, 3)}</span></div>`
      )
      .join('')}</div>
    <div class="svc-delta ${direction}" ${tip}>${text}</div>`;
}
