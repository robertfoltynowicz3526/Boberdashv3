import {pinButton} from '../components/ui.js';
const esc = (value = '') => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

export const renderNotesListView = ({ host, model, selectedNoteId }) => {
  if (!host) return;
  if (!model?.results?.length) {
    host.innerHTML = '<p class="loading-state">Brak notatek.</p>';
    return;
  }
  host.innerHTML = model.results.map((note) => `
    <article class="noteCard ${selectedNoteId === note.id ? 'is-active' : ''}" style="--note-accent:${esc(note.color || 'rgba(54, 124, 43, 0.45)')}" data-note-id="${esc(note.id)}" role="button" tabindex="0" aria-label="Otwórz notatkę: ${esc(note.title || '(bez tytułu)')}">
      <header class="noteCard__header">
        <div class="noteCard__titleRow"><strong class="noteCard__title">${esc(note.title || '(bez tytułu)')}</strong>${pinButton(note)}</div>
        <p class="noteCard__meta"><span class="noteCard__metaLabel">Powiązanie:</span> ${esc(note.relationLabel || (note.linkType === 'order' ? note.orderLabel : 'Wolna'))}</p>
      </header>
      <p class="notePreview">${esc(note.preview || "")}</p>
      <footer class="noteCard__footer"><time>${esc(note.updatedLabel || note.createdLabel || '—')}</time><span aria-hidden="true">•••</span></footer>
    </article>
  `).join('');
};

const fmt = (v) => {
  if (!v) return '—';
  const d = v?.toDate ? v.toDate() : new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('pl-PL');
};

export const buildNoteTxt = (note, orderLabel = '') => `Tytuł: ${note.title || '(bez tytułu)'}\nUtworzono: ${fmt(note.createdAt)}\nZaktualizowano: ${fmt(note.updatedAt)}\nPowiązanie: ${note.linkType === 'order' ? `${orderLabel || note.orderLabel || note.linkedOrderId || ''}` : 'Wolna'}\n---\n${note.contentText || ''}`;

// Preserve the editor's formatting without importing event handlers or embedded content.
export function noteFragment(note) {
  const fragment = document.createDocumentFragment();
  if (!note.contentHtml) {
    fragment.append(note.contentText || '');
    return fragment;
  }
  const template = document.createElement('template');
  template.innerHTML = note.contentHtml;
  const allowed = new Set('A B STRONG EM I U S STRIKE UL OL LI BR P DIV H1 H2 CODE PRE BLOCKQUOTE'.split(' '));
  function copy(parent, source) {
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) parent.append(child.data);
      else if (allowed.has(child.nodeName)) {
        const node = document.createElement(child.nodeName);
        if (child.nodeName === 'A' && /^(https?:|mailto:)/i.test(child.getAttribute('href') || '')) node.href = child.getAttribute('href');
        copy(node, child);
        parent.append(node);
      } else if (child.nodeName !== 'SCRIPT' && child.nodeName !== 'STYLE') copy(parent, child);
    }
  }
  copy(fragment, template.content);
  return fragment;
}
