// Read-only ZKTeco client (port of HRMS-BACK-END checkin/zk/ZkClient.java). Plain Node, no dependencies.
//
// It connects to a terminal (TCP 4370), asks for the record count and the attendance log, and disconnects.
// It never clears, changes or disables anything on the terminal.
//
// Protocol (as in the open-source pyzk library): every TCP packet is "PP\x82}" + 4-byte length, then
// command (2), checksum (2), session (2), reply number (2) and data, all little endian.

import net from 'node:net';

const CMD_CONNECT = 1000;
const CMD_EXIT = 1001;
const CMD_AUTH = 1102;
const CMD_GET_FREE_SIZES = 50;
const CMD_ATTLOG_RRQ = 13;
const CMD_PREPARE_DATA = 1500;
const CMD_DATA = 1501;
const CMD_FREE_DATA = 1502;
const CMD_PREPARE_BUFFER = 1503;
const CMD_READ_BUFFER = 1504;
const CMD_ACK_OK = 2000;
const CMD_ACK_UNAUTH = 2005;
const MAX_CHUNK = 0xffc0;
const USHRT_MAX = 65535;
/** No terminal log is this big; a larger length means the stream is not what we expect. */
const MAX_PACKET = 16 * 1024 * 1024;
const MAGIC = Buffer.from([0x50, 0x50, 0x82, 0x7d]);

/** 16-bit one's complement checksum over the packet (checksum field zero). */
export function checksum(p) {
  let sum = 0;
  let i = 0;
  for (; i + 1 < p.length; i += 2) {
    sum += p[i] | (p[i + 1] << 8);
    if (sum > USHRT_MAX) sum -= USHRT_MAX;
  }
  if (i < p.length) sum += p[p.length - 1];
  while (sum > USHRT_MAX) sum -= USHRT_MAX;
  return ~sum & 0xffff;
}

/** The scrambled comm key a terminal with a password asks for (pyzk make_commkey, ticks 50). */
export function commKey(key, session) {
  let k = 0;
  for (let i = 0; i < 32; i++) {
    const bit = (key >>> i) & 1;
    k = ((k << 1) | bit) >>> 0;
  }
  k = (k + session) >>> 0;
  const b = Buffer.alloc(4);
  b.writeUInt32LE(k, 0);
  b[0] ^= 0x5a; // 'Z'
  b[1] ^= 0x4b; // 'K'
  b[2] ^= 0x53; // 'S'
  b[3] ^= 0x4f; // 'O'
  const s = [b[2], b[3], b[0], b[1]];
  const t = 50;
  return Buffer.from([s[0] ^ t, s[1] ^ t, t, s[3] ^ t]);
}

/** The terminal packs date and time into one number. Returns "yyyy-MM-ddTHH:mm:ss" or null for a broken clock. */
export function decodeTime(raw) {
  let t = raw >>> 0;
  const second = t % 60;
  t = Math.floor(t / 60);
  const minute = t % 60;
  t = Math.floor(t / 60);
  const hour = t % 24;
  t = Math.floor(t / 24);
  const day = (t % 31) + 1;
  t = Math.floor(t / 31);
  const month = (t % 12) + 1;
  t = Math.floor(t / 12);
  const year = t + 2000;
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (d.getUTCDate() !== day || d.getUTCMonth() !== month - 1) return null; // e.g. 31 February
  return d.toISOString().slice(0, 19);
}

function cString(buf, from, len) {
  let end = from;
  while (end < from + len && buf[end] !== 0) end++;
  return buf.toString('ascii', from, end).trim();
}

export class ZkClient {
  constructor(socket, timeoutMs) {
    this.socket = socket;
    this.timeoutMs = timeoutMs;
    this.session = 0;
    this.reply = USHRT_MAX - 1;
    this.respCmd = 0;
    this.respData = Buffer.alloc(0);
    this.lastSession = 0;
    this.buffer = Buffer.alloc(0);
    this.waiter = null;
    this.error = null;
    socket.on('data', (d) => {
      this.buffer = Buffer.concat([this.buffer, d]);
      this.wake();
    });
    socket.on('error', (e) => {
      this.error = e;
      this.wake();
    });
    socket.on('close', () => {
      this.error ??= new Error('The terminal closed the connection.');
      this.wake();
    });
  }

  wake() {
    const w = this.waiter;
    if (w) {
      this.waiter = null;
      w();
    }
  }

  /** Exactly n bytes from the socket (times out like Java's SO_TIMEOUT). */
  async readExactly(n) {
    const deadline = Date.now() + this.timeoutMs;
    while (this.buffer.length < n) {
      if (this.error) throw this.error;
      const left = deadline - Date.now();
      if (left <= 0)
        throw Object.assign(new Error('No answer in time.'), {
          code: 'ETIMEDOUT'
        });
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiter = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    }
    const out = this.buffer.subarray(0, n);
    this.buffer = this.buffer.subarray(n);
    return Buffer.from(out);
  }

  /** Connects and signs in (comm key 0 unless the terminal has one set). */
  static async connect(host, port, key = 0, timeoutMs = 15000) {
    const socket = await new Promise((resolve, reject) => {
      const s = net.createConnection({ host, port });
      const timer = setTimeout(() => {
        s.destroy();
        reject(
          Object.assign(new Error('No answer in time.'), { code: 'ETIMEDOUT' })
        );
      }, timeoutMs);
      s.once('connect', () => {
        clearTimeout(timer);
        resolve(s);
      });
      s.once('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
    const c = new ZkClient(socket, timeoutMs);
    try {
      await c.command(CMD_CONNECT, Buffer.alloc(0));
      c.session = c.lastSession;
      if (c.respCmd === CMD_ACK_UNAUTH)
        await c.command(CMD_AUTH, commKey(key, c.session));
      if (c.respCmd !== CMD_ACK_OK)
        throw new Error(
          `The terminal refused the connection (code ${c.respCmd}).`
        );
      return c;
    } catch (e) {
      socket.destroy();
      throw e;
    }
  }

  /** All attendance records on the terminal: [{ userId, time: "yyyy-MM-ddTHH:mm:ss", punch }]. */
  async attendance() {
    const records = await this.recordCount();
    const out = [];
    if (records === 0) return out;
    const data = await this.readWithBuffer(CMD_ATTLOG_RRQ);
    if (data.length < 4) return out;
    const total = data.readInt32LE(0);
    const size = Math.floor(total / records);
    if (size !== 8 && size !== 16 && size !== 40) {
      throw new Error(
        `Unexpected record size ${size} (${total} bytes for ${records} records).`
      );
    }
    for (let off = 4; off + size <= data.length; off += size) {
      const r = data.subarray(off, off + size);
      let user, time, punch;
      if (size === 8) {
        user = String(r.readUInt16LE(0));
        time = decodeTime(r.readUInt32LE(3));
        punch = r[7];
      } else if (size === 16) {
        user = String(r.readUInt32LE(0));
        time = decodeTime(r.readUInt32LE(4));
        punch = r[9];
      } else {
        user = cString(r, 2, 24);
        time = decodeTime(r.readUInt32LE(27));
        punch = r[31];
      }
      if (time && user) out.push({ userId: user, time, punch });
    }
    return out;
  }

  async close() {
    try {
      await this.command(CMD_EXIT, Buffer.alloc(0));
    } catch {
      // the terminal may already have dropped the connection
    }
    this.socket.destroy();
  }

  async recordCount() {
    await this.command(CMD_GET_FREE_SIZES, Buffer.alloc(0));
    if (this.respCmd !== CMD_ACK_OK || this.respData.length < 80)
      throw new Error('The terminal did not report its record count.');
    return this.respData.readInt32LE(32); // fields[8]
  }

  async readWithBuffer(command) {
    const req = Buffer.alloc(11);
    req.writeUInt8(1, 0);
    req.writeUInt16LE(command, 1);
    req.writeInt32LE(0, 3);
    req.writeInt32LE(0, 7);
    await this.command(CMD_PREPARE_BUFFER, req);
    if (this.respCmd === CMD_DATA) return this.respData; // small: the data came with the answer
    if (this.respCmd !== CMD_ACK_OK || this.respData.length < 5) {
      throw new Error(
        `The terminal did not prepare its records (code ${this.respCmd}).`
      );
    }
    const size = this.respData.readInt32LE(1);
    if (size < 0 || size > MAX_PACKET)
      throw new Error('The terminal reported an impossible size.');
    const parts = [];
    for (let start = 0; start < size; start += MAX_CHUNK) {
      parts.push(
        await this.readChunk(start, Math.min(MAX_CHUNK, size - start))
      );
    }
    await this.command(CMD_FREE_DATA, Buffer.alloc(0));
    return Buffer.concat(parts);
  }

  async readChunk(start, size) {
    const req = Buffer.alloc(8);
    req.writeInt32LE(start, 0);
    req.writeInt32LE(size, 4);
    await this.command(CMD_READ_BUFFER, req);
    if (this.respCmd === CMD_DATA) return this.respData;
    if (this.respCmd !== CMD_PREPARE_DATA)
      throw new Error(
        `The terminal did not send records (code ${this.respCmd}).`
      );
    const total = this.respData.readInt32LE(0);
    const parts = [];
    let have = 0;
    // data packets until we have it all, then an ACK_OK
    while (have < total) {
      await this.receive();
      if (this.respCmd !== CMD_DATA)
        throw new Error(
          `The terminal stopped sending records (code ${this.respCmd}).`
        );
      parts.push(this.respData);
      have += this.respData.length;
    }
    await this.receive();
    return Buffer.concat(parts);
  }

  /** Sends a command and reads its answer into respCmd / respData. */
  async command(cmd, data) {
    this.reply = (this.reply + 1) % USHRT_MAX;
    const packet = Buffer.alloc(8 + data.length);
    packet.writeUInt16LE(cmd, 0);
    packet.writeUInt16LE(0, 2);
    packet.writeUInt16LE(this.session & 0xffff, 4);
    packet.writeUInt16LE(this.reply & 0xffff, 6);
    data.copy(packet, 8);
    packet.writeUInt16LE(checksum(packet), 2);
    const top = Buffer.alloc(8);
    MAGIC.copy(top, 0);
    top.writeUInt32LE(packet.length, 4);
    this.socket.write(Buffer.concat([top, packet]));
    await this.receive();
  }

  /** Reads one framed packet. */
  async receive() {
    const head = await this.readExactly(8);
    if (!head.subarray(0, 4).equals(MAGIC))
      throw new Error('This does not look like a ZKTeco terminal.');
    const len = head.readUInt32LE(4);
    if (len < 8 || len > MAX_PACKET)
      throw new Error('The terminal sent a broken packet.');
    const p = await this.readExactly(len);
    this.respCmd = p.readUInt16LE(0);
    this.lastSession = p.readUInt16LE(4);
    this.respData = p.subarray(8);
  }
}
