// Run: node tests/caesar-answers.test.mjs
// The loader for Caesar's price answers (tools/caesar-answers): reads his filled file, checks it, writes the Hebrew
// diff, the products SQL with its rollback, and the question-24 set prices. Runs nothing live: the "live" table here is
// tools/caesar-answers/sample-live-products.json, with made-up prices.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseTable, parsePrice, norm, check, buildSql, renderDiff, rulesWithSets, loadRepo } from "../tools/caesar-answers/answers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "tools/caesar-answers");
const repo = loadRepo(), live = JSON.parse(readFileSync(join(DIR, "sample-live-products.json"), "utf8"));
const sample = parseTable(readFileSync(join(DIR, "sample-filled.csv"), "utf8"));
let n = 0; const t = (name, f) => { f(); n++; console.log("ok", name); };
const HEAD = "קבוצה,מוצר,מחיר ליחידה (₪),הערה";
const run = (lines, opt = {}) => check(parseTable([HEAD, ...lines].join("\n")), { ...repo, live, ...opt });

t("the made-up filled file loads clean", () => {
  const r = check(sample, { ...repo, live });
  assert.deepEqual(r.errors, []);
  assert.equal(r.changes.length, 50);
  assert.equal(r.unanswered.length, 3);
  assert.deepEqual(r.sets, { light: 9, none: 4 });
  assert.equal(r.warnings.length, 1, "the one note from Caesar is listed for a person to read");
  const oak = r.changes.find((c) => c.id === "tb-oak");
  assert.deepEqual([oak.before, oak.after, oak.inLive], [111, 999, true]);
  assert.equal(r.changes.filter((c) => c.inLive === false).length, 49);
});

t("every one of the 52 asked-for items is a known product, found by its Hebrew name", () => {
  const names = sample.slice(1, 53).map((r) => r[1]);
  const byName = new Set(Object.values(repo.catalog.items).map((p) => norm(p.name)));
  for (const nm of names) assert.ok(byName.has(norm(nm)), nm);
});

t("parsing: BOM, CRLF, quoted commas, a table pasted from Excel (tabs)", () => {
  assert.deepEqual(parseTable('﻿a,b\r\n"1,200","x ""y"""\r\n'), [["a", "b"], ["1,200", 'x "y"']]);
  assert.deepEqual(parseTable("מוצר\tמחיר\nכיסא קיסר\t25\n\n"), [["מוצר", "מחיר"], ["כיסא קיסר", "25"]]);
  const r = check(parseTable("מוצר\tמחיר\nכיסא קיסר\t25"), { ...repo, live });
  assert.deepEqual([r.errors, r.changes[0].id, r.changes[0].after], [[], "ch-caesar", 25]);
});

t("prices: shekel sign, thousands, empty and words", () => {
  assert.equal(parsePrice("₪1,200"), 1200);
  assert.equal(parsePrice(" 35 ש\"ח"), 35);
  assert.equal(parsePrice("12.00"), 12);
  assert.equal(parsePrice(""), null);
  assert.ok(Number.isNaN(parsePrice("לפי הצעה")));
});

t("names written another way still match (gershayim, geresh, spaces)", () => {
  const r = run(['כלים,סט סכו"ם,7,', "שולחנות,שולחן לואי עגול  1.6 מ',90,"]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.changes.map((c) => c.id), ["cutlery-set", "tb-louis-160"]);
});

t("stops on: unknown product (with a suggestion), the same product twice, negative, part shekels, a price that is not per unit", () => {
  const r = run(["כיסאות,כיסא קיסר שחור,20,", "כיסאות,כיסא גסטון,20,", "כיסאות,כיסא גסטון,22,", "מפות,מפת כותנה,-5,", "מפות,מפת פשתן,12.5,"]);
  assert.equal(r.errors.length, 4, r.errors.join("\n"));
  assert.match(r.errors[0], /אין מוצר בשם הזה.*אולי "כיסא קיסר/);
  assert.match(r.errors[1], /כבר מופיע בשורה 3/);
  assert.match(r.errors[2], /שלילי/);
  assert.match(r.errors[3], /שקלים שלמים/);
  const u = check(parseTable("מוצר,מחיר,יחידה\nכוס יין,30,לזוג\nצלחת לבנה,4,ליחידה\nמאוורר,90,לאירוע"), { ...repo, live });
  assert.equal(u.errors.length, 1); assert.match(u.errors[0], /לזוג.*שאלה 23/);
  assert.equal(u.changes.length, 2);
});

t("warns but goes on: words instead of a price, a 0, a very high price, a note", () => {
  const r = run(["כיסאות,כיסא גסטון,לפי הצעה,", "כיסאות,כיסא קיסר,0,", "מזנונים,מזנון יווני,25000,", "פחים,פח אשפה דקורטיבי מעץ,15,כולל שקיות"]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.length, 4);
  assert.ok(r.unanswered.includes("כיסא גסטון"));
  assert.equal(r.changes.length, 3);
});

t("an id column works, and a name that disagrees with it is flagged", () => {
  const r = check(parseTable("מזהה,מוצר,מחיר\nch-gaston,כיסא קיסר,40\nnope,,1"), { ...repo, live });
  assert.equal(r.errors.length, 1); assert.match(r.errors[0], /nope/);
  assert.equal(r.changes[0].id, "ch-gaston");
  assert.match(r.warnings[0], /לא תואמים/);
});

t("a file with no price or product column says so", () => {
  assert.match(check(parseTable("a,b\n1,2"), { ...repo, live }).errors.join(" "), /עמודת מחיר.*|עמודת מוצר/);
});

t("the SQL: one transaction, updates guarded by today's price, new rows switched off, a count check, and a rollback of only those rows", () => {
  const sql = buildSql(check(sample, { ...repo, live }), { date: "2026-12-14" });
  const apply = sql.split("## Apply")[1].split("## Rollback")[0], back = sql.split("## Rollback")[1];
  assert.match(apply, /begin;[\s\S]*commit;/); assert.match(back, /begin;[\s\S]*commit;/);
  assert.match(apply, /update public\.products set price_ils=999, updated_at=now\(\) where id='tb-oak' and price_ils is not distinct from 111;/);
  assert.equal((apply.match(/^\('/gm) || []).length, 49);
  assert.ok(!/,true,\d+\)/.test(apply), "no new row goes in switched on");
  assert.match(apply, /on conflict \(id\) do nothing;/);
  assert.match(apply, /if n <> 50 then raise exception/);
  assert.match(back, /update public\.products set price_ils=111, updated_at=now\(\) where id='tb-oak' and price_ils=999;/);
  assert.match(back, /delete from public\.products where active=false and \(id, price_ils\) in \(values /);
  assert.equal((back.match(/\('[a-z0-9-]+', \d+\)/g) || []).length, 49);
  assert.ok(!/drop |truncate |alter /i.test(sql));
  for (const id of ["dish", "ch-byron"]) assert.ok(!sql.includes(`'${id}'`), `${id} was not in the file and is not touched`);
  // a product the live table already holds at the same price is left out of the SQL
  const same = check(parseTable(`${HEAD}\nשולחנות,שולחן עץ אלון ענק,111,`), { ...repo, live });
  assert.equal(buildSql(same), null);
});

t("the Hebrew diff names each change in plain words", () => {
  const d = renderDiff(check(sample, { ...repo, live }));
  assert.match(d, /- שולחן עץ אלון ענק: 111 ₪ ← 999 ₪ ליחידה לאירוע/);
  assert.match(d, /- כיסא קיסר: אין מחיר ← 24 ₪ ליחידה לאירוע \(שורה חדשה, כבויה עד שמדליקים\)/);
  assert.match(d, /סט כיבוד קל: 9 ₪ לסועד/);
  assert.match(d, /עוד בלי מחיר/);
  const bad = renderDiff(run(["כיסאות,כיסא שלא קיים,5,"]));
  assert.match(bad, /יש 1 בעיות, ולכן לא נכתב כלום/);
});

t("rules.json: only the set_price line changes, and a second load replaces it", () => {
  const before = repo.rulesText, once = rulesWithSets(before, { light: 9, none: 4 });
  assert.equal(JSON.parse(once).set_price.light, 9);
  const added = once.split("\n").filter((l) => !before.split("\n").includes(l));
  assert.deepEqual(added, ['  "set_price": {"light":9,"none":4},']);
  assert.equal(once.split("\n").length, before.split("\n").length + 1);
  const twice = rulesWithSets(once, { light: 10 });
  assert.equal(twice.split("\n").length, once.split("\n").length);
  assert.deepEqual(JSON.parse(twice).set_price, { light: 10, none: 4 });
  assert.equal(rulesWithSets(before, {}), null);
});

t("the command: writes diff, SQL and rules into its own folder; with a problem it writes only the diff and exits 1", () => {
  const out = mkdtempSync(join(tmpdir(), "ca-"));
  const cli = join(DIR, "answers.mjs");
  execFileSync(process.execPath, [cli, join(DIR, "sample-filled.csv"), "--products", join(DIR, "sample-live-products.json"), "--out", out], { stdio: "pipe" });
  for (const f of ["diff.md", "products-prices.sql", "rules.json"]) assert.ok(existsSync(join(out, f)), f);
  assert.equal(readFileSync(join(ROOT, "engine/rules.json"), "utf8"), repo.rulesText, "engine/rules.json is untouched without --write");
  const out2 = mkdtempSync(join(tmpdir(), "ca-"));
  execFileSync(process.execPath, [cli, join(DIR, "sample-filled.csv"), "--out", out2], { stdio: "pipe" });
  assert.ok(existsSync(join(out2, "diff.md")) && !existsSync(join(out2, "products-prices.sql")), "no live export: no SQL");
  const bad = join(out2, "bad.csv");
  writeFileSync(bad, `${HEAD}\nכיסאות,כיסא קיסר,-1,\n`);
  const out3 = mkdtempSync(join(tmpdir(), "ca-"));
  let code = 0; try { execFileSync(process.execPath, [cli, bad, "--products", join(DIR, "sample-live-products.json"), "--out", out3], { stdio: "pipe" }); } catch (e) { code = e.status; }
  assert.equal(code, 1);
  assert.ok(existsSync(join(out3, "diff.md")) && !existsSync(join(out3, "products-prices.sql")) && !existsSync(join(out3, "rules.json")));
  for (const d of [out, out2, out3]) rmSync(d, { recursive: true, force: true });
});

t("a live export whose price isn't a whole number is an error, never written into the SQL (code review 13.12)", () => {
  const id = "tb-oak", name = repo.catalog.items[id].name;
  for (const bad of [null, "1; drop table products", 12.5]) {
    const lv = live.map((p) => (p.id === id ? { ...p, price_ils: bad } : p));
    const r = check(parseTable(`מוצר,מחיר\n${name},150`), { ...repo, live: lv });
    assert.equal(r.errors.length, 1, String(bad)); assert.match(r.errors[0], /לייצא את הטבלה שוב/);
    assert.equal(r.changes.length, 0);
  }
});

console.log(n, "tests passed");
