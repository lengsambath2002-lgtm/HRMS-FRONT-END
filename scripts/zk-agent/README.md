# HRMS ZKTeco agent

HRMS runs in the cloud and cannot open a connection to a terminal inside your office. This small program runs
on any always-on PC in the office (same network as the terminals), reads their attendance logs and sends the
punches to HRMS. It only reads: it never clears, changes or switches off anything on a terminal.

Needs Node.js 18 or newer. No `npm install`.

## Set up

1. In HRMS, **Settings → Check-in methods**: switch on **Machine**, add each terminal with its IP address
   (for example `192.168.1.201`, port `4370`) and copy the **machine key** shown once (`cohr_m_…`).
   Lost it? **New key** issues another one (the old one stops working).
2. Copy this folder to the office PC, then `copy config.example.json config.json` and fill in:
   - `apiUrl`: your HRMS address followed by `/api`, for example `https://hr.example.com/api`.
   - `machines`: one entry per terminal: `key` (required). `address` / `port` override what is set in HRMS
     (leave empty to use HRMS). `commKey` only if the terminal has a communication password.
3. Test: `node zk-agent.mjs --test` connects to every terminal and prints how many records it holds.
4. First load: `node zk-agent.mjs --once --period MONTH` (or `YEAR`) sends older punches.
5. Run it for good: `node zk-agent.mjs`.

Keep `config.json` private: the keys let anyone record punches for your company.

### Start it with Windows

Task Scheduler → Create Task: run whether the user is logged on or not; trigger **At startup**; action
`node.exe` with arguments `zk-agent.mjs` and **Start in** this folder; Settings: restart every minute if it
fails. (Or use NSSM / pm2 if you already have them.) On Linux use a systemd service.

## What it does

- Every minute it asks HRMS (`GET /api/v1/checkin/machine/config`, signed with the machine key) for the
  terminal's address, the company's **machine sync** schedule and time zone, and whether someone pressed
  **Sync now**.
- **Automatic** schedule (default): every 15 minutes 07:00–09:30 and 16:30–19:00, Monday to Friday, in the
  company's time zone. Each read sends punches from the day before the last successful read (at most 7 days),
  so late check-outs and weekends are caught up. **Custom**: the times and days set in HRMS.
- **Sync now** in HRMS: read within a minute, for the chosen period (week, month, year).
- Punches go to `POST /api/v1/checkin/machine/punch` as `{ "punches": [{ "employeeId", "time" }] }` in batches.
  HRMS matches `employeeId` (the user ID on the terminal) to the employee's internal ID, then login ID, and
  skips punches it already has, so sending the same punches twice is harmless. The reply lists unknown IDs.
- `zk-agent-state.json` remembers the last read; delete it to start over.

## Files

- `zk-agent.mjs`: the agent. `zk-client.mjs`: read-only ZKTeco protocol (port of the server's old `ZkClient`).
- Database change for **Sync now**: `supabase/migrations/20260102000003_integration_fixes.sql` (applied).
  (`attendance_machine.sync_requested_at`, `sync_period`). Copy it to `supabase/migrations/` and apply it.
