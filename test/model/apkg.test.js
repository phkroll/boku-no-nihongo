import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readApkg } from '../../js/model/apkg.js';
import { makeCollection, makeZip } from '../support/fake-apkg.js';

const MODEL = { id: 1700000000001, name: 'Sentence', fields: ['Expression', 'Meaning', 'Notes'] };
const DECKS = [{ id: 1, name: 'Default' }, { id: 2, name: 'Course::Lesson 1' }];

function deck(notes) {
  return makeCollection({ models: [MODEL], decks: DECKS, notes });
}

test('reads note types, decks and notes in id order with named fields, tags and deck', async () => {
  const db = deck([
    { id: 20, mid: MODEL.id, tags: 'b', fields: ['二', 'two', ''], did: 2 },
    { id: 10, mid: MODEL.id, tags: 'a grammar', fields: ['一', 'one', 'n'], did: 2 },
  ]);
  const r = await readApkg(makeZip({ 'collection.anki2': db, 0: new Uint8Array([1, 2]), media: new TextEncoder().encode('{}') }, new Set(['collection.anki2'])));
  assert.deepEqual(r.models, [{ id: MODEL.id, name: 'Sentence', fields: MODEL.fields }]);
  assert.deepEqual(r.decks.map((d) => d.name), ['Default', 'Course::Lesson 1']);
  assert.deepEqual(r.notes.map((n) => n.id), [10, 20]);
  assert.deepEqual(r.notes[0], { id: 10, modelId: MODEL.id, tags: ['a', 'grammar'], fields: { Expression: '一', Meaning: 'one', Notes: 'n' }, deckId: 2 });
});

test('long fields spanning several database pages and many rows come back intact', async () => {
  const long = `${'長い文。'.repeat(3000)}<b>end</b>`;
  const notes = Array.from({ length: 600 }, (_, i) => ({ id: 1000 + i, mid: MODEL.id, tags: '', fields: [`文${i}`, i === 300 ? long : `m${i}`, ''], did: 1 }));
  const r = await readApkg(makeZip({ 'collection.anki21': deck(notes) }));
  assert.equal(r.notes.length, 600);
  assert.equal(r.notes[300].fields.Meaning, long);
  assert.equal(r.notes[599].fields.Expression, '文599');
});

test('prefers collection.anki21 over the placeholder collection.anki2', async () => {
  const real = deck([{ id: 1, mid: MODEL.id, tags: '', fields: ['real', '', ''], did: 1 }]);
  const placeholder = deck([{ id: 1, mid: MODEL.id, tags: '', fields: ['update Anki', '', ''], did: 1 }]);
  const r = await readApkg(makeZip({ 'collection.anki2': placeholder, 'collection.anki21': real }));
  assert.equal(r.notes[0].fields.Expression, 'real');
});

test('clear errors for the newest format and for files that are not decks', async () => {
  await assert.rejects(readApkg(makeZip({ 'collection.anki21b': new Uint8Array([1]) })), /newest Anki format/);
  await assert.rejects(readApkg(new TextEncoder().encode('hello')), /Not an Anki deck/);
});
