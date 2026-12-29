#!/usr/bin/env node
// HRMS office agent for ZKTeco terminals. Runs on a PC in the office (same network as the terminals), reads
// their attendance logs (read-only, TCP 4370) and posts the punches to the HRMS API, signed with each
// machine's key (header X-Machine-Key), on the company's machine sync schedule. See README.md.
//
//   node zk-agent.mjs                 run forever (checks every minute what is due)
//   node zk-agent.mjs --once          read every machine now (last 7 days, or --period MONTH|YEAR) and exit
//   node zk-agent.mjs --test          connect to every machine, print how many records it holds, post nothing
//   node zk-agent.mjs --config other.json
//
// Plain Node 18+ (global fetch), no dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZkClient } from './zk-client.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const configPath = path.resolve(
  option('--config', path.join(here, 'config.json'))
);
if (!fs.existsSync(configPath)) {
  console.error(
    `No config at ${configPath}. Copy config.example.json to config.json and fill it in.`
  );
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const API = String(config.apiUrl || '').replace(/\/+$/, '');
if (!API) {
  console.error(
    'config.apiUrl is missing (for example https://hr.example.com/api).'
  );
  process.exit(1);
}
const machinesConf = Array.isArray(config.machines) ? config.machines : [];
if (machinesConf.length === 0) {
  console.error(
    'config.machines is empty: add one entry with the key HR got when adding each machine.'
  );
  process.exit(1);
}
const TIMEOUT_MS = Number(config.timeoutMs || 15000);
const POLL_MS = Math.max(30, Number(config.pollSeconds || 60)) * 1000;
const BATCH = Math.min(5000, Math.max(100, Number(config.batchSize || 2000)));
const statePath = path.resolve(
  path.dirname(configPath),
  config.stateFile || 'zk-agent-state.json'
);

const log = (...a) => console.log(new Date().toISOString(), ...a);
const warn = (...a) => console.warn(new Date().toISOString(), ...a);
const keyHint = (k) => String(k).slice(0, 12) + '…'; // never log the whole key

// ------------------------------------------------------------------ state (what was handled already)

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch {
    return { machines: {} };
  }
}
function saveState(s) {
  fs.writeFileSync(statePath, JSON.stringify(s, null, 2));
}
const state = loadState();
state.machines ??= {};

// ------------------------------------------------------------------ API

async function api(method, p, key, body) {
  const res = await fetch(API + p, {
    method,
    headers: {
      'X-Machine-Key': key,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60000)
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok)
    throw new Error(
      `${method} ${p}: HTTP ${res.status} ${json?.message ?? ''}`.trim()
    );
  return json?.payload;
}

// ------------------------------------------------------------------ time in the company's zone

function localNow(timeZone) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23'
  });
  const p = Object.fromEntries(
    f.formatToParts(new Date()).map((x) => [x.type, x.value])
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    hhmm: `${p.hour}:${p.minute}`,
    day: p.weekday.toUpperCase().slice(0, 3)
  };
}

const addDays = (date, n) => {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Same as MachineSyncService.since: WEEK = last 7 days, MONTH = since the same day last month, YEAR = since 1 January. */
function since(period, today) {
  const p = String(period || 'WEEK').toUpperCase();
  if (p === 'YEAR') return today.slice(0, 4) + '-01-01';
  if (p === 'MONTH') {
    const [y, m, d] = today.split('-').map(Number);
    const last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 2, Math.min(d, last)))
      .toISOString()
      .slice(0, 10);
  }
  return addDays(today, -6);
}

/** The default ("Automatic") schedule shown in Settings: every 15 min 07:00–09:30 and 16:30–19:00, Mon–Fri. */
function autoSlots() {
  const out = new Set();
  const add = (from, to) => {
    for (let t = from; t <= to; t += 15)
      out.add(
        `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(
          t % 60
        ).padStart(2, '0')}`
      );
  };
  add(7 * 60, 9 * 60 + 30);
  add(16 * 60 + 30, 19 * 60);
  return out; // includes the 09:00 and 19:00 catch-up reads
}
const AUTO = autoSlots();
const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];

function due(sync, now) {
  if (!sync || sync.mode !== 'CUSTOM')
    return WEEKDAYS.includes(now.day) && AUTO.has(now.hhmm);
  return (
    (sync.days || []).includes(now.day) && (sync.times || []).includes(now.hhmm)
  );
}

// ------------------------------------------------------------------ one machine

async function readTerminal(address, port, commKey) {
  const c = await ZkClient.connect(address, port, commKey, TIMEOUT_MS);
  try {
    return await c.attendance();
  } finally {
    await c.close();
  }
}

/** Reads one terminal and posts its punches from `from` (yyyy-MM-dd) on. Returns the server's answer. */
async function syncMachine(entry, cfg, from) {
  const m = cfg.machine;
  const address = entry.address || m.address;
  const port = Number(entry.port || m.port || 4370);
  if (!address)
    throw new Error(
      `Machine "${m.name}" has no address (set it in HRMS or in config.json).`
    );
  const punches = await readTerminal(address, port, Number(entry.commKey || 0));
  const fromTs = from + 'T00:00:00';
  const list = punches
    .filter((p) => p.time >= fromTs)
    .map((p) => ({ employeeId: p.userId, time: p.time }));
  let read = 0,
    added = 0;
  const unknown = new Set();
  // an empty batch still tells HRMS the terminal was read (lastSeenAt)
  for (let i = 0; i === 0 || i < list.length; i += BATCH) {
    const r = await api('POST', '/v1/checkin/machine/punch', entry.key, {
      punches: list.slice(i, i + BATCH)
    });
    read += r?.read ?? 0;
    added += r?.added ?? 0;
    for (const u of r?.unknownIds ?? []) unknown.add(u);
  }
  return {
    name: m.name,
    address,
    onTerminal: punches.length,
    sent: list.length,
    read,
    added,
    unknownIds: [...unknown]
  };
}

async function config_(entry) {
  return api('GET', '/v1/checkin/machine/config', entry.key);
}

// ------------------------------------------------------------------ modes

async function runOnce(period) {
  for (const entry of machinesConf) {
    try {
      const cfg = await config_(entry);
      const today = localNow(cfg.timeZone || 'Asia/Phnom_Penh').date;
      const r = await syncMachine(entry, cfg, since(period, today));
      log(
        `[${r.name}] ${r.onTerminal} on terminal, ${r.sent} sent, ${r.added} added` +
          (r.unknownIds.length
            ? `, unknown IDs: ${r.unknownIds.join(', ')}`
            : '')
      );
      state.machines[cfg.machine.id] = {
        ...(state.machines[cfg.machine.id] || {}),
        lastReadDate: today
      };
      saveState(state);
    } catch (e) {
      warn(`[${keyHint(entry.key)}] ${e.message}`);
    }
  }
}

async function runTest() {
  for (const entry of machinesConf) {
    try {
      const cfg = await config_(entry);
      const m = cfg.machine;
      const address = entry.address || m.address;
      const port = Number(entry.port || m.port || 4370);
      const started = Date.now();
      const punches = await readTerminal(
        address,
        port,
        Number(entry.commKey || 0)
      );
      log(
        `[${m.name}] ${address}:${port} answered in ${
          Date.now() - started
        } ms, ${punches.length} records` +
          (punches.length ? `, newest ${punches[punches.length - 1].time}` : '')
      );
    } catch (e) {
      warn(`[${keyHint(entry.key)}] ${e.message}`);
    }
  }
}

const running = new Set();

async function tick() {
  for (const entry of machinesConf) {
    if (running.has(entry.key)) continue;
    running.add(entry.key);
    (async () => {
      try {
        const cfg = await config_(entry);
        const id = cfg.machine.id;
        const st = (state.machines[id] ??= {});
        const now = localNow(cfg.timeZone || 'Asia/Phnom_Penh');
        let from = null;
        let why = null;
        if (cfg.syncRequestedAt && cfg.syncRequestedAt !== st.handledRequest) {
          from = since(cfg.syncPeriod, now.date);
          why = `"Sync now" (${cfg.syncPeriod || 'WEEK'})`;
        } else if (
          due(cfg.machineSync, now) &&
          st.lastSlot !== `${now.date} ${now.hhmm}`
        ) {
          // from the day before the last successful read (catches late check-outs and weekends), at most 7 days back
          const week = since('WEEK', now.date);
          from = st.lastReadDate ? addDays(st.lastReadDate, -1) : week;
          if (from < week) from = week;
          why = 'schedule';
        }
        if (!from) return;
        st.lastSlot = `${now.date} ${now.hhmm}`;
        const r = await syncMachine(entry, cfg, from);
        st.lastReadDate = now.date;
        if (why.startsWith('"Sync')) st.handledRequest = cfg.syncRequestedAt;
        saveState(state);
        log(
          `[${r.name}] ${why}: since ${from}, ${r.sent} sent, ${r.added} added` +
            (r.unknownIds.length
              ? `, unknown IDs: ${r.unknownIds.slice(0, 20).join(', ')}`
              : '')
        );
      } catch (e) {
        warn(`[${keyHint(entry.key)}] ${e.message}`);
      } finally {
        running.delete(entry.key);
      }
    })();
  }
}

if (flag('--test')) {
  await runTest();
} else if (flag('--once')) {
  await runOnce(option('--period', 'WEEK'));
} else {
  log(
    `HRMS ZKTeco agent: ${
      machinesConf.length
    } machine(s), API ${API}, checking every ${POLL_MS / 1000} s`
  );
  await tick();
  setInterval(tick, POLL_MS);
}
