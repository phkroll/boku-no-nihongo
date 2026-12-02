// Reads an Anki deck package (.apkg) without libraries: a zip holding an SQLite database.
// Only what an import needs: note types (fields), decks, notes, cards. Media files are skipped.
// Works in the browser and in Node (DecompressionStream for zip entries).

// ---- zip ----------------------------------------------------------------------------------

function zipEntries(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not an Anki deck (no zip directory)');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = new Map();
  for (let n = 0; n < count; n += 1) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('Damaged deck file (zip directory)');
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    out.set(name, { method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function unzipEntry(bytes, entry) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = entry.local + 30 + v.getUint16(entry.local + 26, true) + v.getUint16(entry.local + 28, true);
  const raw = bytes.subarray(start, start + entry.size);
  if (entry.method === 0) return raw;
  if (entry.method !== 8) throw new Error(`Unsupported zip compression (${entry.method})`);
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---- SQLite (read-only: walk table b-trees, decode records) ------------------------------

function varint(b, p) {
  let n = 0n;
  for (let i = 0; i < 8; i += 1) {
    const c = b[p + i];
    n = (n << 7n) | BigInt(c & 0x7f);
    if (c < 0x80) return [n, p + i + 1];
  }
  return [(n << 8n) | BigInt(b[p + 8]), p + 9];
}
const num = (big) => (big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(big) : big);

function openDb(b) {
  if (new TextDecoder().decode(b.subarray(0, 15)) !== 'SQLite format 3') throw new Error('Not an Anki deck (no database)');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const raw = v.getUint16(16);
  const pageSize = raw === 1 ? 65536 : raw;
  if (v.getUint32(56) !== 1) throw new Error('Unsupported database text encoding');
  return { b, v, pageSize, usable: pageSize - b[20] };
}

// Payload of one cell, following overflow pages.
function payload(db, p, size) {
  const { b, v, usable } = db;
  const x = usable - 35;
  if (size <= x) return b.subarray(p, p + size);
  const m = Math.floor(((usable - 12) * 32) / 255) - 23;
  let local = m + ((size - m) % (usable - 4));
  if (local > x) local = m;
  const out = new Uint8Array(size);
  out.set(b.subarray(p, p + local), 0);
  let got = local;
  let next = v.getUint32(p + local);
  while (got < size && next) {
    const at = (next - 1) * db.pageSize;
    const take = Math.min(usable - 4, size - got);
    out.set(b.subarray(at + 4, at + 4 + take), got);
    got += take;
    next = v.getUint32(at);
  }
  return out;
}

function record(bytes) {
  let [hlen, p] = varint(bytes, 0);
  hlen = Number(hlen);
  const types = [];
  while (p < hlen) {
    const [t, q] = varint(bytes, p);
    types.push(Number(t));
    p = q;
  }
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let d = hlen;
  const text = new TextDecoder();
  return types.map((t) => {
    if (t === 0) return null;
    if (t === 8) return 0;
    if (t === 9) return 1;
    if (t >= 1 && t <= 6) {
      const len = [0, 1, 2, 3, 4, 6, 8][t];
      let n = 0n;
      for (let i = 0; i < len; i += 1) n = (n << 8n) | BigInt(bytes[d + i]);
      n = BigInt.asIntN(len * 8, n);
      d += len;
      return num(n);
    }
    if (t === 7) {
      const f = v.getFloat64(d);
      d += 8;
      return f;
    }
    const len = (t - (t % 2 ? 13 : 12)) / 2;
    const slice = bytes.subarray(d, d + len);
    d += len;
    return t % 2 ? text.decode(slice) : slice;
  });
}

// All rows of a table b-tree: [rowid, values].
function* tableRows(db, page) {
  const { b, v } = db;
  const base = (page - 1) * db.pageSize;
  const h = page === 1 ? base + 100 : base;
  const type = b[h];
  const cells = v.getUint16(h + 3);
  const ptrs = h + (type === 0x05 ? 12 : 8);
  for (let i = 0; i < cells; i += 1) {
    const c = base + v.getUint16(ptrs + i * 2);
    if (type === 0x05) {
      yield* tableRows(db, v.getUint32(c));
    } else if (type === 0x0d) {
      const [size, p1] = varint(b, c);
      const [rowid, p2] = varint(b, p1);
      yield [num(rowid), record(payload(db, p2, Number(size)))];
    } else {
      throw new Error('Unexpected database page');
    }
  }
  if (type === 0x05) yield* tableRows(db, v.getUint32(h + 8));
}

// Column definitions from CREATE TABLE text (top-level parts that aren't constraints).
function columnDefs(sqlText) {
  const sql = sqlText.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  const body = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')'));
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of body) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts.map((s) => s.trim()).filter((s) => !/^(primary|unique|check|foreign|constraint)\b/i.test(s))
    .map((s) => ({ name: s.split(/\s+/)[0].replace(/^["`[]|["`\]]$/g, ''), rowid: /\binteger\s+primary\s+key\b/i.test(s) }));
}

// rows of a table as objects; an INTEGER PRIMARY KEY column takes the rowid.
export function readTable(db, name) {
  const master = [...tableRows(db, 1)].map(([, r]) => r).find((r) => r[0] === 'table' && r[1] === name);
  if (!master) return null;
  const cols = columnDefs(master[4]);
  return [...tableRows(db, master[3])].map(([rowid, vals]) => Object.fromEntries(cols.map((c, i) => [c.name, c.rowid ? rowid : vals[i] ?? null])));
}

// ---- Anki ---------------------------------------------------------------------------------

// → { models: [{ id, name, fields[] }], decks: [{ id, name }], notes: [{ id, modelId, tags[], fields{} , deckId }] }
export async function readApkg(bytes) {
  const entries = zipEntries(bytes);
  const name = ['collection.anki21', 'collection.anki2'].find((n) => entries.has(n));
  if (!name) {
    if (entries.has('collection.anki21b')) throw new Error('This deck uses the newest Anki format, which can’t be read yet. In Anki: File → Export → tick “Support older Anki versions”.');
    throw new Error('Not an Anki deck (no collection)');
  }
  const db = openDb(await unzipEntry(bytes, entries.get(name)));
  const col = readTable(db, 'col')?.[0];
  const models = col?.models ? Object.values(JSON.parse(col.models)) : [];
  if (!models.length) throw new Error('This deck’s format can’t be read yet (no note types found)');
  const decks = Object.values(JSON.parse(col.decks || '{}')).map((d) => ({ id: Number(d.id), name: d.name }));
  const deckOfNote = new Map();
  for (const c of readTable(db, 'cards') ?? []) if (!deckOfNote.has(c.nid)) deckOfNote.set(c.nid, c.did);
  const byId = new Map(models.map((m) => [Number(m.id), m]));
  const notes = (readTable(db, 'notes') ?? [])
    .sort((a, b) => a.id - b.id)
    .map((n) => {
      const m = byId.get(Number(n.mid));
      const vals = String(n.flds ?? '').split('\x1f');
      const fields = Object.fromEntries((m?.flds ?? []).map((f, i) => [f.name, vals[i] ?? '']));
      return { id: n.id, modelId: Number(n.mid), tags: String(n.tags ?? '').trim().split(/\s+/).filter(Boolean), fields, deckId: deckOfNote.get(n.id) };
    });
  return {
    models: models.map((m) => ({ id: Number(m.id), name: m.name, fields: m.flds.map((f) => f.name) })),
    decks,
    notes,
  };
}
