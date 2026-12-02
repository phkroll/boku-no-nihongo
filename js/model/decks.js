// Decks: named, ordered sets of links to units (words, kanji, grammar, sentences, notes).
// Units are global and exist once; a deck only links to them. A membership carries what only
// this deck says about the unit (lesson, the deck's own note, original field values).
import { getUnit, newId, nowIso, parseRef, makeRef, KINDS } from './data.js';

export function addDeck(data, { name, source, origin = { kind: 'learner' } }, { id = newId(), now = nowIso(), importId } = {}) {
  const n = String(name ?? '').trim();
  if (!n) throw new Error('A deck needs a name');
  const deck = { id, name: n, members: [], origin, created: now, updated: now };
  if (source?.trim()) deck.source = source.trim();
  if (importId) deck.importId = importId;
  data.decks.push(deck);
  return deck;
}

export function getDeck(data, id) {
  return data.decks.find((d) => d.id === id);
}

export function renameDeck(data, id, name, { now = nowIso() } = {}) {
  const deck = getDeck(data, id);
  const n = String(name ?? '').trim();
  if (!n) throw new Error('A deck needs a name');
  deck.name = n;
  deck.updated = now;
}

// Adds a unit at the end; a unit already in the deck keeps its place and gets missing info filled.
export function addToDeck(data, deckId, ref, info = {}, { now = nowIso() } = {}) {
  const deck = getDeck(data, deckId);
  if (!deck) throw new Error('Deck not found');
  if (!getUnit(data, ref)) throw new Error(`Not found: ${ref}`);
  const existing = deck.members.find((m) => m.ref === ref);
  if (existing) {
    for (const [k, v] of Object.entries(info)) if (v !== undefined && v !== '' && !(k in existing)) existing[k] = v;
    return existing;
  }
  const member = { ref };
  for (const [k, v] of Object.entries(info)) if (v !== undefined && v !== '') member[k] = v;
  deck.members.push(member);
  deck.updated = now;
  return member;
}

export function removeFromDeck(data, deckId, ref, { now = nowIso() } = {}) {
  const deck = getDeck(data, deckId);
  deck.members = deck.members.filter((m) => m.ref !== ref);
  deck.updated = now;
}

// [{ deck, member }] for every deck that holds the unit.
export function decksOf(data, ref) {
  return data.decks.flatMap((deck) => deck.members.filter((m) => m.ref === ref).map((member) => ({ deck, member })));
}

// Called before a unit is removed.
export function removeFromAllDecks(data, ref) {
  for (const deck of data.decks) deck.members = deck.members.filter((m) => m.ref !== ref);
}

// A unit the learner has done something with: edited, rated, related, noted, or added by hand.
function touched(data, ref, unit) {
  if (!unit.importId || unit.origin?.kind === 'learner') return true;
  if (unit.updated !== unit.created) return true;
  if (data.ratings.some((r) => r.target.unit === ref || (r.target.members ?? []).includes(ref))) return true;
  if (data.relations.some((r) => r.members.includes(ref))) return true;
  if (data.notes.some((n) => (n.refs ?? []).includes(ref))) return true;
  return false;
}

// Units that only this deck holds and that the learner never touched — they go with the deck.
// Sentences that stay keep the words and grammar they use.
export function deckOnlyUnits(data, deckId) {
  const deck = getDeck(data, deckId);
  const elsewhere = new Set(data.decks.filter((d) => d.id !== deckId).flatMap((d) => d.members.map((m) => m.ref)));
  const going = new Set(deck.members.map((m) => m.ref).filter((ref) => {
    const unit = getUnit(data, ref);
    return unit && !elsewhere.has(ref) && !touched(data, ref, unit);
  }));
  for (const s of data.sentences) {
    if (going.has(makeRef('sentence', s.id))) continue;
    for (const use of s.uses ?? []) if (use.wordId) going.delete(makeRef('word', use.wordId));
    for (const g of s.grammarIds ?? []) going.delete(makeRef('grammar', g));
  }
  return [...going];
}

export function countByKind(refs) {
  const out = {};
  for (const ref of refs) out[parseRef(ref).kind] = (out[parseRef(ref).kind] ?? 0) + 1;
  return out;
}

// Removes the deck; with withUnits, also its deck-only untouched units (see deckOnlyUnits).
// deleteUnit is passed in to avoid a module cycle with units.js.
export function deleteDeck(data, deckId, { withUnits = false, deleteUnit } = {}) {
  const going = withUnits ? deckOnlyUnits(data, deckId) : [];
  data.decks = data.decks.filter((d) => d.id !== deckId);
  for (const ref of going) deleteUnit(data, ref);
  return going.length;
}

// Members of a kind in deck order, as units.
export function deckUnits(data, deckId, kind) {
  const deck = getDeck(data, deckId);
  if (!deck) return [];
  return deck.members.filter((m) => parseRef(m.ref).kind === kind).map((m) => getUnit(data, m.ref)).filter(Boolean);
}

export function deckCounts(deck) {
  const out = Object.fromEntries(KINDS.map((k) => [k, 0]));
  for (const m of deck.members) out[parseRef(m.ref).kind] += 1;
  return out;
}
