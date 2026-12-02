import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLLECTION, KINDS, emptyData, makeRef, UNKNOWN } from '../../js/model/data.js';
import { addUnit, addMeaning, addReading } from '../../js/model/units.js';
import { addRelation } from '../../js/model/relations.js';
import { addRating } from '../../js/model/ratings.js';
import { addDeck, addToDeck } from '../../js/model/decks.js';
import { ensureStarter } from '../../js/model/starter.js';
import { mergeImport } from '../../js/model/io.js';
import { TABLES, checkData, classDiagram, erDiagram } from '../../js/model/schema.js';
import { KIND_UI } from '../../js/ui/kinds.js';
import { schemaDoc } from '../../scripts/schema-doc.mjs';

const errors = (d) => checkData(d).filter((p) => p.level === 'error');

function sample() {
  const d = ensureStarter(emptyData());
  const k = addUnit(d, 'kanji', { char: '開' });
  const r = addReading(k, { kana: 'あ.く', type: 'kun' });
  addMeaning(k, { gloss: 'open' });
  const w = addUnit(d, 'word', { reading: 'あく', writings: [{ text: '開く' }], wordClass: 'verb', verbGroup: 'u', kanjiUses: [{ char: '開', reading: 'あ', readingId: r.id }], tagIds: ['t1'] });
  const m = addMeaning(w, { gloss: 'to open' });
  const g = d.grammar[0];
  addUnit(d, 'sentence', { text: '開いた。', uses: [{ wordId: w.id, form: ['past'] }], grammarIds: [g.id] });
  const wRef = makeRef('word', w.id);
  addUnit(d, 'note', { text: 'あく or ひらく?', open: true, refs: [wRef] });
  const rel = addRelation(d, { type: 'confuses', members: [wRef, UNKNOWN] });
  addRating(d, { unit: wRef, to: 'meaning', meaningId: m.id }, { value: 'known' });
  addRating(d, { unit: makeRef('relation', rel.id) }, { value: 'partly' });
  const deck = addDeck(d, { name: 'Lesson 1' });
  addToDeck(d, deck.id, wRef, { lesson: '1' });
  d.tags.push({ id: 't1', name: 'N5' });
  return { d, w, k };
}

test('data built by the model passes the schema', () => {
  assert.deepEqual(errors(sample().d), []);
});

test('published data passes the schema (content and knowledge together)', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
  const d = emptyData();
  mergeImport(d, read('content.json'));
  mergeImport(d, read('knowledge.json'));
  assert.deepEqual(errors(d), []);
});

test('finds missing required fields, values not allowed, dangling refs, duplicates', () => {
  const { d, w, k } = sample();
  delete w.created;
  w.wordClass = 'adjective';
  w.kanjiUses[0].readingId = 'gone';
  d.notes[0].refs.push('word:gone');
  addUnit(d, 'kanji', { char: '閉' }).char = k.char;
  const msgs = errors(d).map((p) => `${p.table} ${p.message}`);
  assert.ok(msgs.includes('word created: missing'));
  assert.ok(msgs.includes('word word_class: “adjective” is not one of the allowed values'));
  assert.ok(msgs.includes('kanji_use reading_id: gone not found'));
  assert.ok(msgs.includes('note_about entry_ref: word:gone not found'));
  assert.ok(msgs.includes('kanji char: “開” used twice'));
});

test('unknown fields are reported as info, not errors', () => {
  const { d, w } = sample();
  w.someday = 1;
  assert.deepEqual(errors(d), []);
  assert.ok(checkData(d).some((p) => p.level === 'info' && p.message.startsWith('someday')));
});

test('every field the edit screens offer is in the schema', () => {
  for (const kind of KINDS) {
    const table = TABLES.find((t) => t.collection === COLLECTION[kind]);
    const known = new Set([...table.columns.map((c) => c.field), ...TABLES.filter((t) => [].concat(t.parent).includes(table.name) || t.parent === 'entry').map((t) => t.field)]);
    for (const f of KIND_UI[kind].fields) assert.ok(known.has(f.key), `${kind}.${f.key}`);
  }
});

test('diagram has every table; docs/schema.md is up to date', () => {
  const diagram = erDiagram();
  for (const t of TABLES) assert.match(diagram, new RegExp(`\\n  ${t.name.toUpperCase()} \\{`));
  assert.equal(readFileSync(new URL('../../docs/schema.md', import.meta.url), 'utf8'), schemaDoc(), 'run npm run schema');
});

test('UML diagram: a class per table, list attributes for plain reference lists, every enumeration used', () => {
  const uml = classDiagram();
  const pascal = (n) => n.replace(/(^|_)(\w)/g, (m, s, ch) => ch.toUpperCase());
  for (const t of TABLES) {
    if (t.scalar) assert.match(uml, new RegExp(`\\[\\] ${t.field}\\?`), t.name);
    else assert.match(uml, new RegExp(`\\n  class ${pascal(t.name)} \\{`), t.name);
  }
  assert.match(uml, /Entry <\|-- Word/);
  assert.match(uml, /Word \*-- "0\.\.\*" Meaning : meanings/);
  assert.match(uml, /class WordClass \{\n    <<enumeration>>/);
});

test('unknown and n/a are valid field states, also for lists', () => {
  const { d, w } = sample();
  w.writings = 'n/a';
  w.suru = 'unknown';
  w.verbGroup = 'n/a';
  assert.deepEqual(errors(d), []);
});
