// Builds a small synthetic .apkg (zip + SQLite in the Anki schema) for tests. No real deck content.
import { DatabaseSync } from 'node:sqlite';
import { deflateRawSync, crc32 } from 'node:zlib';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// models: [{ id, name, fields[] }]; decks: [{ id, name }]; notes: [{ id, mid, tags, fields[], did }]
export function makeCollection({ models, decks, notes }) {
  const dir = mkdtempSync(join(tmpdir(), 'apkg-'));
  const file = join(dir, 'c.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE col (
    id integer primary key, /* 0 */
    models text not null, /* 1 */
    decks text not null /* 2 */
  );
  CREATE TABLE notes (
    id integer primary key, /* 0 */
    guid text not null,
    mid integer not null,
    tags text not null,
    flds text not null
  );
  CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null);`);
  const m = Object.fromEntries(models.map((x) => [x.id, { id: x.id, name: x.name, flds: x.fields.map((name) => ({ name })) }]));
  const d = Object.fromEntries(decks.map((x) => [x.id, x]));
  db.prepare('INSERT INTO col VALUES (1, ?, ?)').run(JSON.stringify(m), JSON.stringify(d));
  const ins = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, ?)');
  const card = db.prepare('INSERT INTO cards VALUES (?, ?, ?)');
  db.exec('BEGIN');
  for (const n of notes) {
    ins.run(n.id, `g${n.id}`, n.mid, n.tags ? ` ${n.tags} ` : '', n.fields.join('\x1f'));
    card.run(n.id + 1, n.id, n.did);
  }
  db.exec('COMMIT');
  db.close();
  const bytes = new Uint8Array(readFileSync(file));
  rmSync(dir, { recursive: true });
  return bytes;
}

// entries: { name: Uint8Array }; deflate: names to compress (others stored).
export function makeZip(entries, deflate = new Set()) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of Object.entries(entries)) {
    const nameBytes = new TextEncoder().encode(name);
    const packed = deflate.has(name) ? new Uint8Array(deflateRawSync(data)) : data;
    const method = deflate.has(name) ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(method, 10);
    cen.writeUInt32LE(crc32(data), 16);
    cen.writeUInt32LE(packed.length, 20);
    cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBytes.length, 28);
    cen.writeUInt32LE(offset, 42);
    parts.push(local, nameBytes, packed);
    central.push(cen, nameBytes);
    offset += 30 + nameBytes.length + packed.length;
  }
  const size = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...central, end]));
}
