import 'server-only';
import { constants, deflateRawSync } from 'zlib';

/**
 * A minimal streaming ZIP writer (deflate, data descriptors, UTF-8 names, no ZIP64), so a company export is
 * sent while it is read from the database instead of being built in memory (Vercel response limits).
 * Each chunk is deflated on its own with a sync flush; the blocks join into one valid deflate stream.
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < buf.length; i++)
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

function dosDateTime(local: string): { time: number; date: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(local);
  if (!m) return { time: 0, date: (1 << 5) | 1 };
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  return {
    time: (h << 11) | (mi << 5) | (s >> 1),
    date: ((Math.max(y, 1980) - 1980) << 9) | (mo << 5) | d
  };
}

interface Entry {
  name: Buffer;
  crc: number;
  csize: number;
  usize: number;
  offset: number;
}

const FLAGS = 0x0808; // bit 3: sizes in data descriptor, bit 11: UTF-8 name

export class ZipStream {
  private offset = 0;
  private entries: Entry[] = [];
  private stamp: { time: number; date: number };

  constructor(localNow: string) {
    this.stamp = dosDateTime(localNow);
  }

  private out(b: Buffer): Buffer {
    this.offset += b.length;
    return b;
  }

  /** Yields the bytes of one file whose content comes from `chunks`. */
  async *entry(
    name: string,
    chunks: AsyncIterable<string>
  ): AsyncGenerator<Buffer> {
    const n = Buffer.from(name, 'utf8');
    const e: Entry = {
      name: n,
      crc: 0,
      csize: 0,
      usize: 0,
      offset: this.offset
    };
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(FLAGS, 6);
    h.writeUInt16LE(8, 8);
    h.writeUInt16LE(this.stamp.time, 10);
    h.writeUInt16LE(this.stamp.date, 12);
    h.writeUInt16LE(n.length, 26);
    yield this.out(Buffer.concat([h, n]));
    for await (const chunk of chunks) {
      const raw = Buffer.from(chunk, 'utf8');
      if (raw.length === 0) continue;
      e.crc = crc32(raw, e.crc);
      e.usize += raw.length;
      const z = deflateRawSync(raw, { finishFlush: constants.Z_SYNC_FLUSH });
      e.csize += z.length;
      yield this.out(z);
    }
    const end = deflateRawSync(Buffer.alloc(0)); // empty final block
    e.csize += end.length;
    yield this.out(end);
    const dd = Buffer.alloc(16);
    dd.writeUInt32LE(0x08074b50, 0);
    dd.writeUInt32LE(e.crc, 4);
    dd.writeUInt32LE(e.csize, 8);
    dd.writeUInt32LE(e.usize, 12);
    yield this.out(dd);
    this.entries.push(e);
  }

  /** The central directory and end record. */
  finish(): Buffer {
    const start = this.offset;
    const parts: Buffer[] = [];
    for (const e of this.entries) {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0);
      c.writeUInt16LE(20, 4);
      c.writeUInt16LE(20, 6);
      c.writeUInt16LE(FLAGS, 8);
      c.writeUInt16LE(8, 10);
      c.writeUInt16LE(this.stamp.time, 12);
      c.writeUInt16LE(this.stamp.date, 14);
      c.writeUInt32LE(e.crc, 16);
      c.writeUInt32LE(e.csize, 20);
      c.writeUInt32LE(e.usize, 24);
      c.writeUInt16LE(e.name.length, 28);
      c.writeUInt32LE(e.offset, 42);
      parts.push(c, e.name);
    }
    const cd = Buffer.concat(parts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(this.entries.length, 8);
    eocd.writeUInt16LE(this.entries.length, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(start, 16);
    return this.out(Buffer.concat([cd, eocd]));
  }
}
