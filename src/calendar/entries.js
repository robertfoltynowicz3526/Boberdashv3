import { parseHours } from '../orders/invoiceStats.js';

export const linkId = entry => String(entry.zlecenieId || entry.orderId || entry.linkedOrderId || entry.idZlecenia || entry.order?.id || '').trim();
const links = day => day.zleceniaPowiazane ?? day.powiazane;
const singleLink = day => day.zlecenieId && !links(day)?.length;
const linkedDrive = entry => entry.driveForOrderHours ?? entry.czasJazdyDlaZlecenia;
const drive = entry => entry.drive ?? entry.jazda ?? entry.driveHours ?? entry.czasJazdy ?? entry.czas_jazdy;

export function manualDrive(day) {
  if (day.manualDrive != null) return parseHours(day.manualDrive);
  if (singleLink(day) && linkedDrive(day) == null) return 0;
  return parseHours(drive(day));
}

export function uniqueEntries(entries, date) {
  const seen = new Set();
  return entries.flatMap((entry, index) => {
    if (!entry) return [];
    const entryId = String(entry.entryId || [date, linkId(entry), index].join(':'));
    const key = JSON.stringify([linkId(entry), entryId]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ ...entry, entryId }];
  });
}

export function dayLinks(day, date = day.date || day.id) {
  const single = singleLink(day);
  const entries = single ? [day] : links(day);
  return uniqueEntries(Array.isArray(entries) ? entries : [], date).map(entry => ({
    entryId: entry.entryId,
    zlecenieId: linkId(entry),
    klientNazwa: entry.klientNazwa || entry.clientName || '',
    jazda: parseHours(linkedDrive(entry) ?? drive(entry)),
    fakturowane: parseHours(entry.invoicedForOrderHours ?? entry.fakturowaneDlaZlecenia ?? entry.fakturowane ?? entry.billed),
    work: single ? 0 : parseHours(entry.work ?? entry.praca),
    over: single ? 0 : parseHours(entry.over ?? entry.nadgodziny)
  }));
}
