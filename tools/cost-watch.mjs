// The cost watch (caesar/cost-watch.md) as part of the monitor: tools/monitor.mjs passes it the back office's usage counts
// for the last 24 hours (health_report.usage) and it says which are over the alert lines. Read-only, no secrets of its own.
// When: hourly in launch week (MONITOR_COST_EVERY_HOURS=1, the default). After launch week, set the repository variable
// MONITOR_COST_EVERY_HOURS=24 to go back to once a day (20:00 Israel time, 18:00 UTC). MONITOR_COST_NOW=1 checks now.
// The monitor runs every 15 minutes; the cost lines are judged only in its first run of a due hour, so an alert repeats at
// most once an hour (or once a day), not every 15 minutes.
export const LINES = [
  // [usage field, env name, default, what to do]; defaults are cost-watch.md's alert table
  ["pictures", "MONITOR_MAX_PICTURES", 150, "pictures in 24 h (cap 500 ≈ 205 ₪): who? caesar/incident-playbook.md §2; pause with PICTURES_PER_DAY"],
  ["top_customer_pictures", "MONITOR_MAX_CUSTOMER_PICTURES", 25, "pictures by one customer in 24 h: abuse? playbook §7"],
  ["chat_calls", "MONITOR_MAX_CHAT", 400, "chat model calls in 24 h (cap 1,500): playbook §2; pause with CHAT_PER_DAY"],
  ["codes_sent", "MONITOR_MAX_CODES", 50, "sign-up code mails in 24 h: someone mailing strangers? playbook §7"],
  ["admin_fails", "MONITOR_MAX_ADMIN_FAILS", 4, "wrong back-office codes in 24 h: someone guessing? playbook §7"],
  ["all_events", "MONITOR_MAX_EVENTS", 3000, "usage rows in 24 h: junk flood filling the database? playbook §4, §7"],
];

export function costDue(env, now = new Date()) {
  if (env.MONITOR_COST_NOW === "1") return true;
  const every = Math.min(24, Math.max(1, Math.round(Number(env.MONITOR_COST_EVERY_HOURS) || 1)));
  return now.getUTCMinutes() < 15 && (now.getUTCHours() - 18 + 24) % every === 0;
}

// problems: lines over their limit. A count that couldn't be read (null) is a problem too, since the watch is blind then.
export function costProblems(u, env = {}) {
  if (!u || typeof u !== "object") return ["cost watch: no usage counts in the report (deploy the new admin)"];
  const out = [];
  for (const [k, e, d, what] of LINES) {
    const v = u[k], max = Number.isFinite(Number(env[e])) && env[e] !== "" && env[e] != null ? Number(env[e]) : d;
    if (v === null || v === undefined) out.push(`cost watch: ${k} couldn't be read`);
    else if (v > max) out.push(`${v} ${what} (alert line ${max})`);
  }
  if (typeof u.codes_sent === "number" && typeof u.signups === "number" && u.codes_sent >= 10 && u.codes_sent > 3 * u.signups)
    out.push(`${u.codes_sent} code mails but only ${u.signups} sign-ups in 24 h: codes sent to people who never sign up? playbook §7`);
  return out;
}

export const costLine = (u) => u ? `last 24 h: ${u.pictures ?? "?"} pictures (top customer ${u.top_customer_pictures ?? "?"}), ${u.chat_calls ?? "?"} chat calls, ${u.codes_sent ?? "?"} codes, ${u.signups ?? "?"} sign-ups, ${u.admin_fails ?? "?"} admin fails, ${u.all_events ?? "?"} events` : "last 24 h: no usage counts";
