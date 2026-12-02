import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData } from '../../js/model/data.js';
import { ensureStarter } from '../../js/model/starter.js';
import { mergeImport } from '../../js/model/io.js';
import { addUnit } from '../../js/model/units.js';
import { readApkg } from '../../js/model/apkg.js';
import { convertApkg, plainText, splitLessonLabel } from '../../js/model/anki-import.js';
import { makeCollection, makeZip } from '../support/fake-apkg.js';

const MODEL = { id: 5, name: 'Grammar sentence', fields: ['Expression', 'Kana', 'English', 'Notes', 'Reading'] };
const DECKS = [{ id: 1, name: 'My Grammar::Part A' }, { id: 2, name: 'Default' }];
const note = (id, expression, kana, english, label) => ({ id, modelId: MODEL.id, tags: [], deckId: 1, fields: { Expression: expression, Kana: kana, English: english, Notes: label, Reading: '' } });

test('plainText drops tags, sounds and entities', () => {
  assert.equal(plainText('<span style="x">見</span><b>える</b>&nbsp;&amp;&#12354;[sound:a.mp3]'), '見える &あ');
  assert.equal(plainText('a<br>b<div>c</div>'), 'a\nb\nc');
});

test('lesson labels: part, lesson, sub-point in both spellings', () => {
  assert.deepEqual(splitLessonLabel('12 Basic - Adjectives: The na-adjective'), { part: 'Basic', lesson: 'Adjectives', sub: 'The na-adjective' });
  assert.deepEqual(splitLessonLabel('104 Essential - Potential Form - No direct objects'), { part: 'Essential', lesson: 'Potential Form', sub: 'No direct objects' });
});

test('grammar deck: sentences, lesson points, our form points linked, deck info on the membership', () => {
  const apkg = {
    models: [MODEL],
    decks: DECKS,
    notes: [
      note(1, '<b>登れた</b>', 'のぼれた', 'Could climb.', '1 Essential - Potential Form - No direct objects'),
      note(2, '食べれば', 'たべれば', 'If (I) eat.', '2 Essential - Conditionals - General conditionals using 「ば」'),
      note(3, '静かな人', 'しずかなひと', 'A quiet person.', '3 Basic - Adjectives: The na-adjective'),
    ],
  };
  const { data, recipes } = convertApkg(apkg, { file: 'g.apkg' });
  assert.deepEqual(recipes, ['Tae Kim grammar sentences']);
  assert.equal(data.decks[0].name, 'My Grammar');
  assert.deepEqual(data.sentences.map((s) => [s.text, s.reading, s.translation]), [
    ['登れた', 'のぼれた', 'Could climb.'], ['食べれば', 'たべれば', 'If (I) eat.'], ['静かな人', 'しずかなひと', 'A quiet person.']]);
  const title = (id) => data.grammar.find((g) => g.id === id);
  assert.equal(title(data.sentences[0].grammarIds[0]).formKey, 'potential');
  assert.deepEqual(data.sentences[1].grammarIds.map((id) => title(id).formKey ?? title(id).title), ['Conditionals', 'conditional-ba']);
  const member = data.decks[0].members.find((m) => m.ref === `sentence:${data.sentences[0].id}`);
  assert.deepEqual([member.lesson, member.notes], ['Potential Form', 'No direct objects']);

  const d = ensureStarter(emptyData());
  const starters = d.grammar.length;
  mergeImport(d, data, { file: 'g.apkg' });
  assert.equal(d.grammar.length, starters + 2, 'only the lessons Conditionals and Adjectives are new');
  const potential = d.grammar.find((g) => g.formKey === 'potential');
  assert.ok(d.sentences.find((s) => s.text === '登れた').grammarIds.includes(potential.id));
  assert.equal(d.decks[0].members.length, 3 + 4);
});

test('a sentence already collected is linked, not duplicated; importing twice adds nothing', () => {
  const d = ensureStarter(emptyData());
  addUnit(d, 'sentence', { text: '静かな人' });
  const apkg = { models: [MODEL], decks: DECKS, notes: [note(3, '静かな人', 'しずかなひと', 'A quiet person.', '3 Basic - Adjectives: The na-adjective')] };
  mergeImport(d, convertApkg(apkg, { file: 'g.apkg' }).data, { file: 'g.apkg' });
  mergeImport(d, convertApkg(apkg, { file: 'g.apkg' }).data, { file: 'g.apkg' });
  assert.equal(d.sentences.length, 1);
  assert.equal(d.sentences[0].translation, 'A quiet person.');
  assert.equal(d.decks.length, 1);
  assert.equal(d.decks[0].members.length, 2);
});

test('a deck without a fitting recipe says which note types it has', () => {
  const apkg = { models: [{ id: 9, name: 'Basic', fields: ['Front', 'Back'] }], decks: DECKS, notes: [{ id: 1, modelId: 9, tags: [], fields: { Front: 'a', Back: 'b' }, deckId: 1 }] };
  assert.throws(() => convertApkg(apkg), /No import recipe fits this deck yet. Note types: Basic \(1 notes; fields: Front, Back\)/);
});

test('whole path: .apkg file → read → convert → merged into the notebook', async () => {
  const bytes = makeZip({ 'collection.anki2': makeCollection({
    models: [MODEL], decks: DECKS,
    notes: [{ id: 7, mid: MODEL.id, tags: '', did: 1, fields: ['<b>行こう</b>', 'いこう', "Let's go.", '7 Essential - Desire and Suggestions - Making a motion to do something using the volitional form (casual)', ''] }],
  }) }, new Set(['collection.anki2']));
  const d = ensureStarter(emptyData());
  mergeImport(d, convertApkg(await readApkg(bytes), { file: 'x.apkg' }).data, { file: 'x.apkg' });
  const s = d.sentences.find((x) => x.text === '行こう');
  assert.ok(s.grammarIds.includes(d.grammar.find((g) => g.formKey === 'volitional').id));
  assert.equal(d.imports.at(-1).file, 'x.apkg');
});
