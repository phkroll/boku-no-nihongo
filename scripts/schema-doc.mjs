// Writes docs/schema.md (Mermaid erDiagram) from js/model/schema.js.
// Usage: npm run schema   ·   node scripts/schema-doc.mjs --check   (fail if docs/schema.md is stale)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { classDiagram, erDiagram } from '../js/model/schema.js';

const FILE = fileURLToPath(new URL('../docs/schema.md', import.meta.url));

export function schemaDoc() {
  return [
    '# Data schema',
    '',
    'Generated from `js/model/schema.js` by `npm run schema`; do not edit by hand.',
    'Storage is one JSON object (IndexedDB); a table is a collection or a list inside a record. Keys are logical: references are ids or `kind:id` strings.',
    '`ENTRY` = any word, kanji, grammar point, sentence or note. `LIST` = array inside the row. Dotted line = matched by value, not by id.',
    'Any field except a key may also hold `"unknown"` (looked at, not known) or `"n/a"` (not applicable); absent = missing.',
    '',
    '## Tables',
    '',
    '```mermaid',
    erDiagram(),
    '```',
    '',
    '## Classes (UML)',
    '',
    'Entry is abstract: Word, Kanji, Grammar, Sentence and Note inherit its fields. ◆ = stored inside the parent · arrow = reference by id · `?` = optional · `[]` = list.',
    '',
    '```mermaid',
    classDiagram(),
    '```',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const doc = schemaDoc();
  if (process.argv.includes('--check')) {
    let current = '';
    try { current = readFileSync(FILE, 'utf8'); } catch {}
    if (current !== doc) {
      console.error('docs/schema.md is out of date: run npm run schema');
      process.exit(1);
    }
  } else {
    writeFileSync(FILE, doc);
    console.log('docs/schema.md written');
  }
}
