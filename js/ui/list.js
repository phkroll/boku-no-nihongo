import { search } from '../model/search.js';
import { KIND_UI, WORD_VIEWS, SINGLE_CLASSES, classTag } from './kinds.js';
import { h, clear, topBar, link, jp, badge, fill, chips } from './dom.js';
import { hrefOf } from './describe.js';
import { COLLECTION, makeRef } from '../model/data.js';

const PAGE = 100;
const BACKUP_DAYS = 14;
const filters = {}; // per kind, kept while navigating

function backupReminder(data) {
  const last = data.meta?.lastExport;
  const days = last ? Math.floor((Date.now() - Date.parse(last)) / 86400000) : null;
  if (days !== null && days < BACKUP_DAYS) return null;
  return h('a', { href: '#/settings', class: 'reminder' }, days === null ? 'No backup yet — export one in Settings' : `Last backup ${days} days ago — export in Settings`);
}

export function render(root, ctx, { kind, deck }) {
  const ui = KIND_UI[kind];
  if (!ui) return ctx.go('#/k/word', { replace: true });
  const f = (filters[kind] ??= { query: '', tagId: '', deckId: '', openOnly: kind === 'note', view: 'all' });
  if (deck) f.deckId = deck;
  if (!ctx.data.decks.some((x) => x.id === f.deckId)) f.deckId = '';
  const memberOf = () => {
    const d = ctx.data.decks.find((x) => x.id === f.deckId);
    return d ? new Map(d.members.map((m) => [m.ref, m])) : null;
  };
  const viewOptions = () => {
    if (f.view.startsWith('class:')) return { wordClasses: [f.view.slice(6)] };
    return WORD_VIEWS.find(([v]) => v === f.view)?.[2] ?? {};
  };
  const results = h('ul', { class: 'list' });
  let shown = PAGE;

  const draw = () => {
    clear(results);
    const units = search(ctx.data, kind, { ...f, ...(kind === 'word' ? viewOptions() : {}) });
    const members = memberOf();
    if (units.length === 0) fill(results, h('li', { class: 'empty' }, ctx.data[COLLECTION[kind]].length ? 'Nothing matches.' : `No ${ui.plural.toLowerCase()} yet. Tap + to add one.`));
    for (const u of units.slice(0, shown)) {
      fill(results, h('li', {}, h('a', { href: hrefOf(makeRef(kind, u.id)), class: 'row' },
        h('span', { class: 'row-main' }, jp(ui.title(u), kind === 'kanji' ? 'big' : '')),
        h('span', { class: 'row-sub' }, kind === 'note' && u.open && badge('open', 'open'),
          kind === 'word' && badge(classTag(u), u.wordClass && u.wordClass !== 'unknown' ? 'tag' : 'warn'),
          members?.get(makeRef(kind, u.id))?.lesson && badge(members.get(makeRef(kind, u.id)).lesson, 'muted-badge'), ui.sub(u)))));
    }
    if (units.length > shown) fill(results, h('li', {}, h('button', { type: 'button', class: 'plain more', onclick: () => { shown += PAGE; draw(); } }, `Show more (${units.length - shown})`)));
  };

  const views = h('div', {});
  const drawViews = () => {
    clear(views);
    fill(views,
      chips(WORD_VIEWS.map(([v, label]) => [v, label]), (v) => f.view === v, (v) => { f.view = v; shown = PAGE; drawViews(); draw(); }),
      h('select', { onchange: (ev) => { f.view = ev.target.value ? `class:${ev.target.value}` : 'all'; shown = PAGE; drawViews(); draw(); } },
        h('option', { value: '' }, 'One word class…'),
        SINGLE_CLASSES.map((c) => h('option', { value: c, selected: f.view === `class:${c}` }, c))));
  };

  const tags = [...ctx.data.tags].sort((a, b) => a.name.localeCompare(b.name));
  if (!tags.some((t) => t.id === f.tagId)) f.tagId = '';
  const proposed = ctx.data.relations.filter((r) => r.status === 'proposed').length;

  fill(root, 
    topBar(ui.plural, link('#/settings', 'Settings'), link(`#/k/${kind}/new`, '+', 'add')),
    backupReminder(ctx.data),
    kind === 'note' && proposed > 0 && h('a', { href: '#/review', class: 'reminder' }, `${proposed} suggested relations to check`),
    h('div', { class: 'filters' },
      kind === 'word' && views,
      h('input', { type: 'search', placeholder: `Search ${ui.plural.toLowerCase()}`, value: f.query, oninput: (ev) => { f.query = ev.target.value; shown = PAGE; draw(); } }),
      ctx.data.decks.length > 0 && h('select', { 'aria-label': 'Deck', onchange: (ev) => { f.deckId = ev.target.value; shown = PAGE; draw(); } },
        h('option', { value: '' }, 'All decks'), [...ctx.data.decks].sort((a, b) => a.name.localeCompare(b.name)).map((x) => h('option', { value: x.id, selected: f.deckId === x.id }, x.name))),
      tags.length > 0 && h('select', { onchange: (ev) => { f.tagId = ev.target.value; draw(); } },
        h('option', { value: '' }, 'All tags'), tags.map((t) => h('option', { value: t.id, selected: f.tagId === t.id }, t.name))),
      kind === 'note' && h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f.openOnly, onchange: (ev) => { f.openOnly = ev.target.checked; draw(); } }), 'Only open'),
    ),
    results,
  );
  if (kind === 'word') drawViews();
  draw();
}
