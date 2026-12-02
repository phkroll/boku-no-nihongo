// The data schema: every table (collection or embedded list), its columns, keys, allowed values and meaning.
// Single source for the generated diagram (docs/schema.md) and for checkData(). No DOM, no storage.
// Storage is unchanged: one JSON object; a "table" here is a collection or a list inside a record.
import {
  COLLECTION, CONFIDENCE, FACETS, FORM_KEYS, KINDS, RATING_VALUES, READING_TYPES, RELATION_STATUS,
  NA, RELATION_TYPES, UNKNOWN, VERB_GROUPS, WORD_CLASSES, WRITTEN_AS,
} from './data.js';

export const ORIGIN_KINDS = ['learner', 'reference', 'suggested'];
export const RATING_SOURCES = ['learner', 'estimate', 'practice'];
const FORMS = FORM_KEYS.map(([k]) => k);

// Column: { field (JSON path, dots for nested), name (column name), type, desc, required?, pk?, ref?, soft?,
//           values?, list?, unique?, allowUnknown? }
// type: id · text · int · bool · time · object.  list: the value is an array of that type.
// ref: 'entry' = "kind:id" of any word, kanji, grammar point, sentence or note; 'relation' = "relation:id";
//      a table name = plain id of a row there. soft: matched by value, not by id (not checked).
const c = (field, type, desc, more = {}) => ({ field, name: more.name ?? snake(field), type, desc, ...more });
function snake(field) {
  return field.replace(/\./g, '_').replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
}

const ENTRY_COLUMNS = [
  c('origin.kind', 'text', 'who added it; reference = shipped, suggested = unchecked', { values: ORIGIN_KINDS, required: true }),
  c('origin.detail', 'text', 'where it came from, e.g. seed id, Tatoeba id'),
  c('notes', 'text', 'free text'),
  c('source', 'text', 'where I met it'),
  c('importId', 'id', 'import that brought it', { ref: 'import' }),
  c('created', 'time', 'when added', { required: true }),
  c('updated', 'time', 'when last changed', { required: true }),
];
const PK = c('id', 'id', 'uuid', { pk: true, required: true });

// Names of the value lists, for the UML enumerations.
export const ENUMS = new Map([
  [ORIGIN_KINDS, 'OriginKind'], [WRITTEN_AS, 'WrittenAs'], [WORD_CLASSES, 'WordClass'], [VERB_GROUPS, 'VerbGroup'],
  [READING_TYPES, 'ReadingType'], [FORMS, 'FormKey'], [RELATION_TYPES, 'RelationType'], [RELATION_STATUS, 'RelationStatus'],
  [FACETS, 'Facet'], [RATING_VALUES, 'RatingValue'], [CONFIDENCE, 'Confidence'], [RATING_SOURCES, 'RatingSource'],
]);

export const TABLES = [
  // ---- entries (units) ----
  {
    name: 'word', collection: 'words', entry: true, desc: 'A word; one reading = one word (開く あく and ひらく are two)',
    columns: [
      PK,
      c('reading', 'text', 'kana, e.g. ひらく'),
      c('usuallyWritten', 'text', 'how it is usually written', { values: WRITTEN_AS }),
      c('wordClass', 'text', 'part of speech', { values: WORD_CLASSES }),
      c('verbGroup', 'text', 'verbs only', { values: VERB_GROUPS }),
      c('suru', 'bool', 'noun usable with する'),
      c('wholeWordReading', 'bool', 'reading not split per kanji, e.g. 今日 きょう'),
      ...ENTRY_COLUMNS,
    ],
  },
  {
    name: 'writing', parent: 'word', field: 'writings', ordered: true, desc: 'A spelling of a word; the first is shown',
    columns: [
      c('text', 'text', 'spelling, e.g. 開く', { required: true }),
      c('common', 'bool', 'common spelling'),
    ],
  },
  {
    name: 'kanji_use', parent: 'word', field: 'kanjiUses', ordered: true, desc: 'A kanji in a word and the reading it has there',
    columns: [
      c('char', 'text', 'the kanji character', { required: true, ref: 'kanji', soft: true }),
      c('reading', 'text', 'kana it has in this word'),
      c('readingId', 'id', 'which reading of the kanji, if known', { ref: 'kanji_reading' }),
      c('base', 'text', 'dictionary form of the reading, if changed (e.g. rendaku)'),
    ],
  },
  {
    name: 'word_form', parent: 'word', field: 'forms', ordered: true, desc: 'An example form of a word, e.g. polite past',
    columns: [
      c('form', 'text', 'chain of forms, e.g. polite, past', { list: true, values: FORMS, required: true }),
      c('writing', 'text', 'the form written, e.g. 寝ました'),
      c('reading', 'text', 'the form in kana'),
    ],
  },
  {
    name: 'kanji', collection: 'kanji', entry: true, desc: 'A kanji character',
    columns: [
      PK,
      c('char', 'text', 'the character', { required: true, unique: true }),
      ...ENTRY_COLUMNS,
    ],
  },
  {
    name: 'kanji_reading', parent: 'kanji', field: 'readings', ordered: true, desc: 'A reading of a kanji',
    columns: [
      PK,
      c('kana', 'text', 'e.g. かい; kun with okurigana as あ.く', { required: true }),
      c('type', 'text', 'kind of reading', { values: READING_TYPES, required: true }),
    ],
  },
  {
    name: 'meaning', parent: ['word', 'kanji'], field: 'meanings', ordered: true, desc: 'A meaning of a word or kanji',
    columns: [
      PK,
      c('gloss', 'text', 'English meaning, e.g. to open', { required: true }),
      c('usage', 'text', 'when this meaning applies'),
      c('unsplit', 'bool', 'imported text, may hold several meanings'),
      c('hidden', 'bool', 'replaced by a split; kept for its ratings'),
      c('splitInto', 'id', 'meanings it was split into', { list: true, ref: 'meaning' }),
    ],
  },
  {
    name: 'grammar', collection: 'grammar', entry: true, desc: 'A grammar point; the verb forms ship with the app',
    columns: [
      PK,
      c('title', 'text', 'name, e.g. Te-form (〜て)', { required: true }),
      c('pattern', 'text', 'e.g. Verb-て + いる'),
      c('meaning', 'text', 'what it expresses'),
      c('explanation', 'text', 'longer text'),
      c('appliesTo', 'text', 'which words it works with'),
      c('formKey', 'text', 'set on the shipped verb forms', { values: FORMS }),
      c('starterKey', 'text', 'set on other shipped points, e.g. reason-kara'),
      ...ENTRY_COLUMNS,
    ],
  },
  {
    name: 'sentence', collection: 'sentences', entry: true, desc: 'A Japanese sentence',
    columns: [
      PK,
      c('text', 'text', 'the sentence', { required: true }),
      c('reading', 'text', 'in kana'),
      c('translation', 'text', 'English'),
      ...ENTRY_COLUMNS,
    ],
  },
  {
    name: 'sentence_word', parent: 'sentence', field: 'uses', ordered: true, desc: 'A word in a sentence and the form it has there',
    columns: [
      c('wordId', 'id', 'the word, if linked', { ref: 'word' }),
      c('text', 'text', 'the word as text, when not linked'),
      c('form', 'text', 'forms used, e.g. polite, past', { list: true, values: FORMS }),
    ],
  },
  {
    name: 'sentence_grammar', parent: 'sentence', field: 'grammarIds', scalar: true, desc: 'A grammar point used in a sentence',
    columns: [c('', 'id', 'the grammar point', { name: 'grammar_id', ref: 'grammar', required: true })],
  },
  {
    name: 'note', collection: 'notes', entry: true, desc: 'My note, open question or discovery',
    columns: [
      PK,
      c('text', 'text', 'the note, question or discovery', { required: true }),
      c('open', 'bool', 'question still open'),
      ...ENTRY_COLUMNS,
    ],
  },
  {
    name: 'note_about', parent: 'note', field: 'refs', scalar: true, desc: 'An entry a note is about',
    columns: [c('', 'text', 'the entry', { name: 'entry_ref', ref: 'entry', required: true })],
  },
  {
    name: 'entry_tag', parent: 'entry', field: 'tagIds', scalar: true, desc: 'A tag on an entry',
    columns: [c('', 'id', 'the tag', { name: 'tag_id', ref: 'tag', required: true })],
  },
  // ---- links and knowledge ----
  {
    name: 'relation', collection: 'relations', desc: 'A stored link between entries; rejected ones stay, hidden',
    columns: [
      PK,
      c('type', 'text', 'kind of link; confuses = my mix-up', { values: RELATION_TYPES, required: true }),
      c('status', 'text', 'proposed = to check', { values: RELATION_STATUS, required: true }),
      c('direction', 'text', 'optional: from member, to member', { list: true, ref: 'entry' }),
      c('notes', 'text', 'e.g. how they differ'),
      c('origin.kind', 'text', 'learner, reference or suggested', { values: ORIGIN_KINDS, required: true }),
      c('origin.detail', 'text', 'where it came from'),
      c('importId', 'id', 'import that brought it', { ref: 'import' }),
      c('created', 'time', 'when added', { required: true }),
      c('updated', 'time', 'when last changed', { required: true }),
    ],
  },
  {
    name: 'relation_member', parent: 'relation', field: 'members', scalar: true, desc: 'A member of a relation: 2+, or 1 + unknown',
    columns: [c('', 'text', 'the entry, or unknown partner', { name: 'entry_ref', ref: 'entry', allowUnknown: true, required: true })],
  },
  {
    name: 'rating', collection: 'ratings', desc: 'What I know about a part of an entry; only added, latest per target counts',
    columns: [
      PK,
      c('target.unit', 'text', 'entry or relation rated', { ref: ['entry', 'relation'], required: true }),
      c('target.from', 'text', 'what I start from', { values: FACETS }),
      c('target.to', 'text', 'what I get to', { values: FACETS }),
      c('target.meaningId', 'id', 'one meaning only', { ref: 'meaning' }),
      c('target.readingId', 'id', 'one kanji reading only', { ref: 'kanji_reading' }),
      c('target.form', 'text', 'forms, e.g. negative, past', { list: true, values: FORMS }),
      c('target.members', 'text', 'relation members told apart', { list: true, ref: 'entry' }),
      c('value', 'text', 'cleared = back to not assessed', { values: RATING_VALUES, required: true }),
      c('confidence', 'text', 'how sure', { values: CONFIDENCE, required: true }),
      c('source', 'text', 'who rated', { values: RATING_SOURCES, required: true }),
      c('note', 'text', 'free text'),
      c('importId', 'id', 'import that brought it', { ref: 'import' }),
      c('at', 'time', 'when rated', { required: true }),
    ],
  },
  // ---- organisation ----
  {
    name: 'deck', collection: 'decks', desc: 'A named, ordered set of links to entries',
    columns: [
      PK,
      c('name', 'text', 'e.g. Tae Kim Grammar', { required: true }),
      c('source', 'text', 'e.g. Anki file name'),
      c('origin.kind', 'text', 'learner, reference or suggested', { values: ORIGIN_KINDS, required: true }),
      c('origin.detail', 'text', 'where it came from'),
      c('importId', 'id', 'import that brought it', { ref: 'import' }),
      c('created', 'time', 'when added', { required: true }),
      c('updated', 'time', 'when last changed', { required: true }),
    ],
  },
  {
    name: 'deck_member', parent: 'deck', field: 'members', ordered: true, desc: 'An entry in a deck, with what only this deck says',
    columns: [
      c('ref', 'text', 'the entry', { name: 'entry_ref', ref: 'entry', required: true }),
      c('lesson', 'text', 'lesson label in this deck'),
      c('notes', 'text', 'the deck\'s own note'),
      c('ankiNote', 'int', 'original Anki note id'),
    ],
  },
  {
    name: 'tag', collection: 'tags', desc: 'A label for entries',
    columns: [PK, c('name', 'text', 'unique, case-insensitive', { required: true, unique: true })],
  },
  {
    name: 'import', collection: 'imports', desc: 'One merge of a file',
    columns: [
      PK,
      c('file', 'text', 'file name'),
      c('at', 'time', 'when imported', { required: true }),
      c('report', 'object', 'conflicts, duplicates, checks found'),
    ],
  },
];

export const ENTRY_TABLES = TABLES.filter((t) => t.entry).map((t) => t.name);
export const tableOf = (name) => TABLES.find((t) => t.name === name);

// Parent tables of a child table; 'entry' stands for all entry tables.
export function parentsOf(table) {
  const p = [].concat(table.parent ?? []);
  return p.includes('entry') ? ENTRY_TABLES : p;
}

// ---- checking data against the schema ----

const TYPE_OK = {
  id: (v) => typeof v === 'string' && v !== '',
  text: (v) => typeof v === 'string',
  int: (v) => Number.isInteger(v),
  bool: (v) => typeof v === 'boolean',
  time: (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)),
  object: (v) => v !== null && typeof v === 'object',
};

function get(row, field) {
  return field === '' ? row : field.split('.').reduce((o, k) => (o == null ? undefined : o[k]), row);
}

// Known ids per referable table, and the "kind:id" refs of entries and relations.
function indexIds(data) {
  const ids = { entry: new Set(), relation: new Set() };
  for (const t of TABLES) ids[t.name] = new Set();
  for (const kind of KINDS) {
    for (const u of data[COLLECTION[kind]] ?? []) {
      ids.entry.add(`${kind}:${u.id}`);
      ids[kind].add(u.id);
      for (const m of u.meanings ?? []) ids.meaning.add(m.id);
      for (const r of kind === 'kanji' ? u.readings ?? [] : []) ids.kanji_reading.add(r.id);
    }
  }
  for (const r of data.relations ?? []) ids.relation.add(`relation:${r.id}`);
  for (const t of data.tags ?? []) ids.tag.add(t.id);
  for (const i of data.imports ?? []) ids.import.add(i.id);
  return ids;
}

// Field states: "unknown" = looked at, not known; "n/a" = not applicable. Allowed in any field but a key.
const isState = (col, v) => !col.pk && (v === UNKNOWN || v === NA);

function checkValue(col, v, ids, problem) {
  if (isState(col, v) && !col.ref) return;
  if (!TYPE_OK[col.type](v)) return problem(`${col.name}: expected ${col.type}, got ${JSON.stringify(v)}`);
  if (col.values && !col.values.includes(v)) return problem(`${col.name}: “${v}” is not one of the allowed values`);
  if (col.ref && !col.soft && !(col.allowUnknown && v === UNKNOWN)) {
    if (![].concat(col.ref).some((r) => ids[r].has(v))) problem(`${col.name}: ${v} not found`);
  }
}

function checkRow(table, row, ids, problem) {
  const known = new Set(table.columns.map((col) => col.field.split('.')[0]));
  for (const child of TABLES.filter((t) => parentsOf(t).includes(table.name))) known.add(child.field);
  for (const col of table.columns) {
    const v = get(row, col.field);
    if (v === undefined || v === null) {
      if (col.required) problem(`${col.name}: missing`);
      continue;
    }
    if (col.list) {
      if (isState(col, v)) continue;
      if (!Array.isArray(v)) problem(`${col.name}: expected a list`);
      else v.forEach((x) => checkValue(col, x, ids, problem));
    } else checkValue(col, v, ids, problem);
  }
  if (!table.scalar && row && typeof row === 'object') {
    for (const k of Object.keys(row)) if (!known.has(k)) problem(`${k}: field not in the schema (kept)`, 'info');
  }
}

// Problems in the data: missing required fields, wrong types, values not allowed, references that don't resolve,
// duplicates of unique columns. Fields the schema doesn't know are reported as 'info' (they are kept, never dropped).
// Each problem: { table, at (path in the data), message, level: error | info, ref? (entry or relation it belongs to) }.
export function checkData(data) {
  const out = [];
  const ids = indexIds(data);
  const walk = (table, rows, where, ref) => {
    const seen = new Map();
    rows.forEach((row, i) => {
      const at = `${where}[${row?.id ?? i}]`;
      const rowRef = ref ?? (table.entry || table.name === 'relation' ? `${table.name}:${row?.id}` : undefined);
      const problem = (message, level = 'error') => out.push({ table: table.name, at, message, level, ...(rowRef ? { ref: rowRef } : {}) });
      checkRow(table, row, ids, problem);
      for (const col of table.columns.filter((x) => x.unique)) {
        const key = String(get(row, col.field) ?? '').toLowerCase();
        if (seen.has(key)) problem(`${col.name}: “${key}” used twice`);
        seen.set(key, true);
      }
      for (const child of TABLES.filter((t) => parentsOf(t).includes(table.name))) {
        const list = row?.[child.field];
        if (list === undefined || list === UNKNOWN || list === NA) continue;
        if (!Array.isArray(list)) problem(`${child.field}: expected a list`);
        else walk(child, list, `${at}.${child.field}`, rowRef);
      }
    });
  };
  for (const t of TABLES.filter((x) => x.collection)) walk(t, data[t.collection] ?? [], t.collection);
  return out;
}

// ---- Mermaid erDiagram ----

const DIAGRAM_TYPE = { id: 'TEXT', text: 'TEXT', time: 'DATETIME', object: 'JSON', int: 'INTEGER', bool: 'BOOLEAN' };
const upper = (name) => name.toUpperCase();
const quote = (s) => `"${s.replace(/"/g, "'")}"`;

function columnLine(col, key) {
  const type = col.list ? 'LIST' : DIAGRAM_TYPE[col.type];
  const values = col.values ? `: ${col.values.join(', ')}` : '';
  const flags = [col.required && !col.pk ? 'required' : '', col.unique ? 'unique' : ''].filter(Boolean).join(', ');
  const desc = [col.desc + values, flags].filter(Boolean).join(' · ');
  return `    ${type} ${col.name}${key ? ` ${key}` : ''} ${quote(desc)}`;
}

function refTargets(col) {
  return [].concat(col.ref ?? []).map((r) => (r === 'entry' ? 'ENTRY' : upper(r)));
}

export function erDiagram() {
  const lines = ['erDiagram', '  ENTRY {', `    TEXT ref PK ${quote('kind:id of any word, kanji, grammar point, sentence or note')}`, '  }'];
  const rels = [];
  for (const t of TABLES) {
    lines.push(`  ${upper(t.name)} {`);
    const parents = parentsOf(t);
    if (t.parent) {
      const fk = parents.length === 1 ? `${parents[0]}_id` : 'entry_ref';
      const owner = t.parent === 'entry' ? 'entry' : parents.length === 1 ? parents[0].replace('_', ' ') : `entry (${parents.join(' or ')})`;
      lines.push(`    TEXT ${fk} FK ${quote(`the ${owner}`)}`);
      if (t.ordered) lines.push(`    INTEGER position ${quote('order in the list')}`);
      const parentNodes = [].concat(t.parent).includes('entry') ? ['ENTRY'] : parents.map(upper);
      for (const p of parentNodes) rels.push(`  ${p} ||--o{ ${upper(t.name)} : ${quote(t.field)}`);
    }
    for (const col of t.columns) {
      const key = col.pk ? 'PK' : col.ref && !col.soft ? 'FK' : '';
      lines.push(columnLine(col, key));
      for (const target of refTargets(col)) {
        const one = col.required && !col.list && !col.allowUnknown && refTargets(col).length === 1 ? '||' : '|o';
        rels.push(`  ${target} ${one}${col.soft ? '..' : '--'}o{ ${upper(t.name)} : ${quote(col.name)}`);
      }
    }
    lines.push('  }');
    if (t.entry) rels.push(`  ENTRY ||--o| ${upper(t.name)} : "is a"`);
  }
  return [...lines, '', ...rels].join('\n');
}

// ---- Mermaid classDiagram (UML) ----
// Entry is abstract and holds the columns all entries share; embedded lists are compositions (◆);
// lists of plain references (tags, grammar ids, note refs, relation members) are list attributes + associations.

const UML_TYPE = { id: 'id', text: 'string', int: 'int', bool: 'bool', time: 'datetime', object: 'object' };
const pascal = (name) => name.replace(/(^|_)(\w)/g, (m, s, ch) => ch.toUpperCase());
const classOf = (ref) => (ref === 'entry' ? 'Entry' : pascal(ref));

function umlMember(col, name = col.field) {
  const base = col.values ? ENUMS.get(col.values) : UML_TYPE[col.type];
  const flags = [col.pk ? 'PK' : '', col.unique ? 'unique' : ''].filter(Boolean).join(', ');
  return `    +${base}${col.list ? '[]' : ''} ${name}${col.required ? '' : '?'}${flags ? ` ${flags}` : ''}`;
}

export function classDiagram() {
  const shared = new Set([PK, ...ENTRY_COLUMNS]);
  const scalarChildren = (owner) => TABLES.filter((t) => t.scalar && [].concat(t.parent).includes(owner));
  const lines = ['classDiagram', '  direction TB'];
  const rels = [];
  const usedEnums = new Set();
  const assoc = (from, col, label) => {
    for (const r of [].concat(col.ref ?? [])) {
      const one = col.required && !col.allowUnknown && [].concat(col.ref).length === 1;
      const many = col.list || col.scalarList ? '0..*' : one ? '1' : '0..1';
      rels.push(`  ${from} ${col.soft ? '..>' : '-->'} "${many}" ${classOf(r)} : ${label}`);
    }
  };
  const members = (cls, columns, owner) => {
    const out = [];
    for (const col of columns) {
      if (col.values) usedEnums.add(col.values);
      out.push(umlMember(col));
      assoc(cls, col, col.field);
    }
    for (const t of scalarChildren(owner)) {
      const col = { ...t.columns[0], list: true, required: false, scalarList: true };
      out.push(umlMember(col, t.field));
      assoc(cls, col, t.field);
    }
    return out;
  };

  const collections = TABLES.filter((t) => t.collection);
  lines.push('  class Data {', '    <<root>>', '    +int version', ...collections.map((t) => `    +${pascal(t.name)}[] ${t.collection}`), '    +object meta', '  }');
  rels.push('  Data *-- "0..*" Entry');
  for (const t of collections.filter((x) => !x.entry)) rels.push(`  Data *-- "0..*" ${pascal(t.name)}`);

  lines.push('  class Entry {', '    <<abstract>>', ...members('Entry', [PK, ...ENTRY_COLUMNS], 'entry'), '  }');
  for (const t of TABLES.filter((x) => !x.scalar)) {
    const cls = pascal(t.name);
    lines.push(`  class ${cls} {`, ...members(cls, t.columns.filter((col) => !(t.entry && shared.has(col))), t.name), '  }');
    if (t.entry) rels.push(`  Entry <|-- ${cls}`);
    for (const p of t.parent ? parentsOf(t) : []) rels.push(`  ${pascal(p)} *-- "0..*" ${cls} : ${t.field}`);
  }
  for (const values of usedEnums) {
    lines.push(`  class ${ENUMS.get(values)} {`, '    <<enumeration>>', ...values.map((v) => `    ${v}`), '  }');
  }
  return [...lines, '', ...rels].join('\n');
}
