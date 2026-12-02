// Turns a read Anki deck (see apkg.js) into app data for a merge import, using a recipe per kind of deck.
// Everything lands in one deck; what only the deck says (lesson, sub-point) stays on the membership.
import { FORM_KEYS, emptyData, makeRef, normalize } from './data.js';
import { EXTRA_GRAMMAR } from './grammar-content.js';

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

// HTML field → plain text: tags, sound refs and entities gone, spaces tidied.
export function plainText(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>|<div\b[^>]*>|<p\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/\[sound:[^\]]*\]/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n[\n ]*/g, '\n')
    .trim();
}

const formPoint = (formKey) => ({ formKey, title: FORM_KEYS.find(([k]) => k === formKey)[1] });
const starterPoint = (starterKey) => ({ starterKey, title: EXTRA_GRAMMAR.find((g) => g.starterKey === starterKey).title });

// ---- Recipe: Tae Kim grammar sentences ------------------------------------------------------
// Notes field: "<n> <Part> - <Lesson>: <Sub-point>" or "<n> <Part> - <Lesson> - <Sub-point>".

export function splitLessonLabel(label) {
  const parts = plainText(label).replace(/^\d+\s+/, '').split(' - ').map((s) => s.trim());
  const part = parts[0] ?? '';
  if (parts.length >= 3) return { part, lesson: parts[1], sub: parts.slice(2).join(' - ') };
  const rest = parts[1] ?? '';
  const i = rest.indexOf(': ');
  return i >= 0 ? { part, lesson: rest.slice(0, i).trim(), sub: rest.slice(i + 2).trim() } : { part, lesson: rest, sub: '' };
}

// Lessons that are exactly one of our form steps.
const LESSON_IS_FORM = { 'Potential Form': 'potential', 'Negative Verbs': 'negative', 'Past Tense': 'past' };
// Sub-points that name one of our points; first match wins. → grammar point keys.
const SUB_POINTS = [
  [/Past-negative/i, [formPoint('negative'), formPoint('past')]],
  [/Causative-Passive/i, [formPoint('causative-passive')]],
  [/^Causative Verbs/i, [formPoint('causative')]],
  [/^Passive Verbs|passive form/i, [formPoint('passive')]],
  [/「～ます」 to make verbs polite/, [formPoint('polite')]],
  [/sequence of verbs with the te-form/i, [formPoint('te')]],
  [/「～ている」 for enduring states|「～てる」/, [formPoint('progressive-teiru')]],
  [/conditionals? using 「ば」|Past conditional using 「ば」/i, [formPoint('conditional-ba')]],
  [/using 「たら/, [formPoint('conditional-tara')]],
  [/natural consequence using 「と」/, [starterPoint('conditional-to')]],
  [/using 「なら/, [starterPoint('conditional-nara')]],
  [/Verbs you want to do with 「たい」/, [formPoint('desire-tai')]],
  [/volitional form/i, [formPoint('volitional')]],
  [/reason or causation using 「から」 and 「ので」/, [starterPoint('reason-kara'), starterPoint('reason-node')]],
];

const TAE_KIM_GRAMMAR = {
  name: 'Tae Kim grammar sentences',
  fits: (model) => ['Expression', 'Kana', 'English', 'Notes'].every((f) => model.fields.includes(f)),
  convert(notes, { deckName, out, origin }) {
    const points = new Map(); // key → grammar unit
    const deck = out.decks[0];
    const point = (key, fields, lessonOfPart) => {
      if (!points.has(key)) {
        const g = { id: `anki-g-${points.size + 1}`, ...fields, origin, source: deckName };
        points.set(key, g);
        out.grammar.push(g);
        deck.members.push({ ref: makeRef('grammar', g.id), ...(lessonOfPart ? { lesson: lessonOfPart } : {}) });
      }
      return points.get(key);
    };
    for (const n of notes) {
      const text = plainText(n.fields.Expression).replace(/\n/g, ' ');
      if (!text) continue;
      const { part, lesson, sub } = splitLessonLabel(n.fields.Notes);
      const grammar = [];
      if (LESSON_IS_FORM[lesson]) grammar.push(point(`form:${LESSON_IS_FORM[lesson]}`, formPoint(LESSON_IS_FORM[lesson]), part));
      else if (lesson) grammar.push(point(`lesson:${lesson}`, { title: lesson }, part));
      for (const p of SUB_POINTS.find(([re]) => re.test(sub))?.[1] ?? []) {
        grammar.push(point(p.formKey ? `form:${p.formKey}` : `starter:${p.starterKey}`, p, part));
      }
      const s = { id: `anki-${n.id}`, text, origin, source: deckName };
      const reading = plainText(n.fields.Kana).replace(/\n/g, ' ');
      const translation = plainText(n.fields.English).replace(/\n/g, ' ');
      if (reading) s.reading = reading;
      if (translation) s.translation = translation;
      const ids = [...new Set(grammar.map((g) => g.id))];
      if (ids.length) s.grammarIds = ids;
      out.sentences.push(s);
      deck.members.push({ ref: makeRef('sentence', s.id), ...(lesson ? { lesson } : {}), ...(sub ? { notes: sub } : {}), ankiNote: n.id });
    }
  },
};

// ---- Recipe: vocabulary list -------------------------------------------------------------
// Back: "【が・く・せい】 (u-verb) – student" — reading and class optional; audio and pitch skipped.

const WORD_CLASS = {
  'u-verb': { wordClass: 'verb', verbGroup: 'u' },
  'ru-verb': { wordClass: 'verb', verbGroup: 'ru' },
  exception: { wordClass: 'verb', verbGroup: 'irregular' },
  'i-adj': { wordClass: 'i-adjective' },
  'na-adj': { wordClass: 'na-adjective' },
};
const HAS_KANJI = /[\u3400-\u9fff々]/;

export function parseVocabBack(back) {
  let rest = plainText(back).split('\n')[0].trim();
  const out = {};
  const r = rest.match(/^【([^】]*)】\s*/);
  if (r) {
    out.reading = r[1].replace(/[・.\s]/g, '');
    rest = rest.slice(r[0].length);
  }
  const c = rest.match(/^\(([^)]*)\)\s*/);
  if (c && WORD_CLASS[c[1].trim()]) {
    Object.assign(out, WORD_CLASS[c[1].trim()]);
    rest = rest.slice(c[0].length);
  }
  out.gloss = rest.replace(/^[–-]\s*/, '').trim();
  return out;
}

// Lesson from the Anki subdeck: "Deck::1- Basic::04 - Verbs" → "Verbs".
const lessonOfDeck = (apkg, deckId) => apkg.decks.find((d) => d.id === deckId)?.name.split('::').at(-1).replace(/^\d+\s*-\s*/, '').trim();

const VOCABULARY = {
  name: 'Vocabulary',
  fits: (model) => ['Expression', 'Back'].every((f) => model.fields.includes(f)) && !model.fields.includes('Kana'),
  convert(notes, { deckName, out, origin, apkg }) {
    const deck = out.decks[0];
    for (const n of notes) {
      const [expression, ...variants] = plainText(n.fields.Expression).split(/[／/]/).map((x) => x.trim()).filter(Boolean);
      if (!expression) continue;
      const { reading, gloss, ...cls } = parseVocabBack(n.fields.Back);
      const w = { id: `anki-${n.id}`, origin, source: deckName, ...cls };
      if (HAS_KANJI.test(expression)) {
        w.writings = [{ text: expression }];
        if (reading) w.reading = reading;
      } else {
        w.reading = expression;
      }
      if (gloss) w.meanings = [{ id: `anki-${n.id}-m`, gloss, ...(/[;,]/.test(gloss) ? { unsplit: true } : {}) }];
      out.words.push(w);
      const lesson = lessonOfDeck(apkg, n.deckId);
      deck.members.push({ ref: makeRef('word', w.id), ...(lesson ? { lesson } : {}),
        ...(variants.length ? { notes: `also: ${variants.join(', ')}` } : {}), ankiNote: n.id });
    }
  },
};

// ---- Recipe: Jlab sentence course -------------------------------------------------------------
// Sentence, kana, dictionary forms (Jlab-Lemma), remarks: translation first, explanations after.

// Words already in the notebook, by writing and by reading; only an unambiguous match counts.
function wordIndex(existing) {
  const by = new Map();
  const add = (key, id) => {
    if (!key) return;
    const k = normalize(key);
    by.set(k, by.has(k) && by.get(k) !== id ? null : id);
  };
  for (const w of existing?.words ?? []) {
    if (Array.isArray(w.writings)) for (const x of w.writings) add(x.text, w.id);
    else add(w.reading, w.id);
  }
  return (text) => by.get(normalize(text)) ?? undefined;
}

const ROMAJI_GLOSS = /^[a-z~'() .-]+:\s/i;

const JLAB = {
  name: 'Jlab sentences',
  fits: (model) => ['Jlab-Kanji', 'Jlab-Hiragana', 'Jlab-Lemma', 'RemarksBack'].every((f) => model.fields.includes(f)),
  convert(notes, { deckName, out, origin, existing }) {
    const deck = out.decks[0];
    const findWord = wordIndex(existing);
    for (const n of notes) {
      const text = plainText(n.fields['Jlab-Kanji']).replace(/\s+/g, '');
      if (!text) continue;
      const [first, ...more] = String(n.fields.RemarksBack ?? '').split(/<br\s*\/?>\s*<br\s*\/?>/i).map(plainText).filter(Boolean);
      const isTranslation = first && !ROMAJI_GLOSS.test(first);
      const s = { id: `anki-${n.id}`, text, origin, source: plainText(n.fields.Source) || deckName };
      const reading = plainText(n.fields['Jlab-Hiragana']).replace(/\s+/g, '');
      if (reading) s.reading = reading;
      if (isTranslation) s.translation = first.replace(/\n/g, ' ');
      const lemmas = [...new Set(plainText(n.fields['Jlab-Lemma']).split(/\s+/).filter(Boolean))];
      if (lemmas.length) s.uses = lemmas.map((l) => (findWord(l) ? { wordId: findWord(l) } : { text: l }));
      out.sentences.push(s);
      const notesText = (isTranslation ? more : [first, ...more]).filter(Boolean).join('\n\n');
      deck.members.push({ ref: makeRef('sentence', s.id), ...(notesText ? { notes: notesText } : {}), ankiNote: n.id });
    }
  },
};

export const RECIPES = [TAE_KIM_GRAMMAR, VOCABULARY, JLAB];

// The deck's name: its most used top-level deck (Anki "Parent::Child" → "Parent").
function mainDeckName(apkg, notes) {
  const names = new Map(apkg.decks.map((d) => [d.id, d.name.split('::')[0]]));
  const count = new Map();
  for (const n of notes) {
    const name = names.get(n.deckId);
    if (name) count.set(name, (count.get(name) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Anki deck';
}

// → { data (app JSON for mergeImport), recipe, skipped: [note type names without a recipe] }
// existing: the notebook, so sentences can link words that are already there.
export function convertApkg(apkg, { file = '', existing } = {}) {
  const out = emptyData();
  const used = [];
  const skipped = [];
  const deckName = mainDeckName(apkg, apkg.notes);
  out.decks.push({ id: `anki-deck-${file || deckName}`, name: deckName, source: file || undefined, origin: { kind: 'reference', detail: `Anki: ${file || deckName}` }, members: [] });
  const origin = { kind: 'reference', detail: `Anki: ${deckName}` };
  for (const model of apkg.models) {
    const notes = apkg.notes.filter((n) => n.modelId === model.id);
    if (!notes.length) continue;
    const recipe = RECIPES.find((r) => r.fits(model));
    if (!recipe) {
      skipped.push(`${model.name} (${notes.length} notes; fields: ${model.fields.join(', ')})`);
      continue;
    }
    recipe.convert(notes, { deckName, out, origin, apkg, existing });
    used.push(recipe.name);
  }
  if (!used.length) throw new Error(`No import recipe fits this deck yet. Note types: ${skipped.join(' · ')}`);
  return { data: out, recipes: used, skipped };
}
