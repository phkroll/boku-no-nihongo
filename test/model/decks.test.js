import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, makeRef } from '../../js/model/data.js';
import { addUnit, deleteUnit, updateUnit } from '../../js/model/units.js';
import { addRelation } from '../../js/model/relations.js';
import { addRating } from '../../js/model/ratings.js';
import { addDeck, addToDeck, decksOf, deckOnlyUnits, deleteDeck, removeFromDeck } from '../../js/model/decks.js';
import { mergeImport } from '../../js/model/io.js';
import { search } from '../../js/model/search.js';
import { migrate } from '../../js/model/migrate.js';

const T = '2026-01-01T00:00:00.000Z';
const imported = (d, kind, fields) => addUnit(d, kind, fields, { importId: 'i1', origin: { kind: 'reference' }, now: T });

test('data without decks gets an empty list', () => {
  assert.deepEqual(migrate({ version: 2, words: [] }).decks, []);
});

test('a unit is shared: two decks link the same word, each with its own info', () => {
  const d = emptyData();
  const w = addUnit(d, 'word', { reading: 'すき' });
  const ref = makeRef('word', w.id);
  const a = addDeck(d, { name: 'Tae Kim' });
  const b = addDeck(d, { name: 'Food' });
  addToDeck(d, a.id, ref, { lesson: 'Adjectives' });
  addToDeck(d, b.id, ref, { notes: 'fond of' });
  addToDeck(d, a.id, ref, { lesson: 'other', notes: 'x' }); // no duplicate, missing info filled
  assert.equal(a.members.length, 1);
  assert.deepEqual(a.members[0], { ref, lesson: 'Adjectives', notes: 'x' });
  assert.deepEqual(decksOf(d, ref).map((x) => x.deck.name), ['Tae Kim', 'Food']);
  removeFromDeck(d, b.id, ref);
  assert.equal(decksOf(d, ref).length, 1);
});

test('deleting a unit removes it from every deck', () => {
  const d = emptyData();
  const w = addUnit(d, 'word', { reading: 'ねる' });
  const deck = addDeck(d, { name: 'x' });
  addToDeck(d, deck.id, makeRef('word', w.id));
  deleteUnit(d, makeRef('word', w.id));
  assert.equal(deck.members.length, 0);
});

test('search filters by deck and keeps deck order', () => {
  const d = emptyData();
  const a = addUnit(d, 'word', { reading: 'あ' });
  const b = addUnit(d, 'word', { reading: 'い' });
  addUnit(d, 'word', { reading: 'う' });
  const deck = addDeck(d, { name: 'x' });
  addToDeck(d, deck.id, makeRef('word', b.id));
  addToDeck(d, deck.id, makeRef('word', a.id));
  assert.deepEqual(search(d, 'word', { deckId: deck.id }).map((u) => u.reading), ['い', 'あ']);
});

test('deleting a deck takes only untouched units that no other deck holds', () => {
  const d = emptyData();
  const deck = addDeck(d, { name: 'Deck 1' });
  const other = addDeck(d, { name: 'Deck 2' });
  const plain = imported(d, 'word', { reading: 'plain' });
  const shared = imported(d, 'word', { reading: 'shared' });
  const rated = imported(d, 'word', { reading: 'rated' });
  const edited = imported(d, 'word', { reading: 'edited' });
  const related = imported(d, 'word', { reading: 'related' });
  const mine = addUnit(d, 'word', { reading: 'mine' });
  const usedWord = imported(d, 'word', { reading: 'used' });
  const keptSentence = addUnit(d, 'sentence', { text: 'kept', uses: [{ wordId: usedWord.id }] });
  for (const w of [plain, shared, rated, edited, related, mine, usedWord]) addToDeck(d, deck.id, makeRef('word', w.id));
  addToDeck(d, other.id, makeRef('word', shared.id));
  addRating(d, { unit: makeRef('word', rated.id) }, { value: 'known' });
  updateUnit(d, makeRef('word', edited.id), { notes: 'mine now' });
  addRelation(d, { type: 'related', members: [makeRef('word', related.id), makeRef('word', mine.id)] });

  assert.deepEqual(deckOnlyUnits(d, deck.id), [makeRef('word', plain.id)]);
  assert.equal(deleteDeck(d, deck.id, { withUnits: true, deleteUnit }), 1);
  assert.deepEqual(d.words.map((w) => w.reading).sort(), ['edited', 'mine', 'rated', 'related', 'shared', 'used']);
  assert.ok(d.sentences.some((s) => s.id === keptSentence.id));
  assert.deepEqual(d.decks.map((x) => x.name), ['Deck 2']);
});

test('deleting a deck without its units keeps everything', () => {
  const d = emptyData();
  const deck = addDeck(d, { name: 'x' });
  addToDeck(d, deck.id, makeRef('word', imported(d, 'word', { reading: 'a' }).id));
  deleteDeck(d, deck.id, { deleteUnit });
  assert.equal(d.words.length, 1);
  assert.equal(d.decks.length, 0);
});

test('merge import links deck members to existing units and appends to the same deck', () => {
  const d = emptyData();
  const w = addUnit(d, 'word', { writings: [{ text: '好き' }], reading: 'すき' });
  const incoming = emptyData();
  imported(incoming, 'word', { writings: [{ text: '好き' }], reading: 'すき' }).id = 'iw1';
  incoming.words[0].id = 'iw1';
  imported(incoming, 'word', { writings: [{ text: '服' }], reading: 'ふく' }).id = 'iw2';
  incoming.decks.push({ id: 'dk', name: 'Tae Kim', source: 'tk.apkg', members: [{ ref: 'word:iw1', lesson: 'Adjectives' }, { ref: 'word:iw2' }] });

  mergeImport(d, incoming, { file: 'tk.apkg' });
  assert.equal(d.decks.length, 1);
  assert.deepEqual(d.decks[0].members.map((m) => m.ref), [makeRef('word', w.id), 'word:iw2']);
  assert.equal(d.decks[0].members[0].lesson, 'Adjectives');

  const again = structuredClone(incoming);
  again.decks[0].id = 'other-id';
  mergeImport(d, again, { file: 'tk.apkg' });
  assert.equal(d.decks.length, 1, 'same name + source = same deck');
  assert.equal(d.decks[0].members.length, 2);
});
