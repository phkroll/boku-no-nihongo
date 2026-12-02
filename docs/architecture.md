# Architecture

Offline Home Screen web app; plain ES modules, no dependencies, no build. Data lives on the device (IndexedDB); JSON files move it in and out.

## Code
| Path | Role |
|---|---|
| `js/model/` | data model, no DOM, runs in Node tests: units, relations, ratings, calculated relations, search, migration, import/export, split for publishing |
| `js/ui/` | screens; `kinds.js` describes each unit kind, screens are generic; `dom.js` builds nodes as text only |
| `js/store.js` | whole data object in one IndexedDB record |
| `sw.js`, `js/version.js` | offline cache + build stamp, written by `npm run stamp` |
| `scripts/` | Node tools: seed conversion, enrichment, publishing, local server, icons |
| `data/` | published data: `content.json` (learning content, CC BY-SA 4.0), `knowledge.json` (ratings, mix-ups, notes) |

## Basic rules
- **Field states:** absent = missing · `"unknown"` = looked at, not known · `"n/a"` or an intentional empty list = not applicable
- **Every record:** `id, tagIds[], notes, origin, importId?, created, updated`
- **`origin`:** `{ kind: 'learner' | 'reference' | 'suggested', detail? }`; suggested = unchecked, shown marked until confirmed
- **Refs:** `"<kind>:<id>"`; meanings `"<kind>:<id>#<meaningId>"`
- **Durability:** `version` in data; migration on load and import; unknown fields kept, never dropped

## Units
| Unit | Fields | Required for quick capture |
|---|---|---|
| **Kanji** | `char` (unique), `readings[] { id, kana, type: on\|kun\|name\|unknown }` (kun okurigana `あ.く`), `meanings[]` | `char` |
| **Word** | `reading`, `writings[] { text, common }`, `usuallyWritten`, `meanings[]`, `wordClass`, `verbGroup`, `suru`, `wholeWordReading`, `kanjiUses[] { char, readingId?, reading, base? }`, `irregularForms[]` | writing **or** reading |
| **Grammar point** | `title`, `pattern`, `meaning`, `explanation`, `appliesTo`, `formKey?` | `title` |
| **Sentence** | `text`, `reading`, `translation`, `uses[] { wordId \| text, form[] }`, `grammarIds[]` | `text` |
| **Note** | `text`, `refs[]`, `open` | `text` |
| **Tag** | `name` (unique, case-insensitive) | |

- One word = one reading (開く あく / ひらく are two words)
- **Meaning:** `{ id, gloss, usage?, unsplit? }`; import never splits; a split meaning stays hidden with `splitInto[]`
- **Forms:** chain of grammar `formKey`s, e.g. `[potential, negative, past]`; starter grammar points ship with origin `reference`

## Relations
`{ type, members[] (2+, or 1 + "unknown"), direction?: [from, to], status: proposed|confirmed|rejected, origin }`
- Types: `looks-similar` · `similar-meaning` · `transitivity-pair` · `politeness-variant` · `related` · `confuses` (personal)
- Rejected relations stay (hidden) so a re-import doesn't bring them back
- **Calculated, never stored:** kanji in word · same writing · same reading · shared gloss · word/grammar in sentence · kanji reading used

## Ratings
`{ target, value: unknown|partly|known|cleared, confidence: sure|probably, source: learner|estimate|practice, note?, at }`
- Append-only; current = latest per target; none = not assessed
- `target: { unit, from?, to?, meaningId?, readingId?, form?, members? }`; facets: writing · reading · meaning · class · kanji-reading · form; omitted part = unspecified

## Deleting
- Unit → its relation memberships (relation removed below 2 members), ratings, sentence `uses` (become text)
- Meaning or reading → its ratings; `kanjiUses.readingId` cleared, text kept

## Import (merge)
- App JSON, partial files allowed; each import gets an `Import { id, file, at }` record
- Match by `id`, else natural key (kanji `char`; word writing + reading; grammar `title`; sentence `text`), else added
- Scalars: incoming fills missing only; lists combined without duplicates; ratings appended; relations combined by type + members
- Never deletes; contradictions and possible duplicates are reported, not resolved

## Data flows
- **Phone → repo:** export backup → `npm run publish-data -- <file>` → `data/` → push → phone: Load published data
- **Enrichment:** reference sources in `out/sources/` → `npm run enrich -- <file>` → import file + review list; fills existing fields only, suggestions as `origin: suggested`
- **Update:** push → GitHub Pages → app fetches the new build in the background, reloads once
