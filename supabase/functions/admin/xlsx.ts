// A real .xlsx file with no library (the functions install nothing): one sheet, right to left, Hebrew headers, a header row that
// stays when scrolling, a filter on it, columns sized to their text, real dates. Every text cell is an inline string, which Excel,
// Numbers on the iPhone and Google Sheets never run as a formula, and a text that starts with = + - @, a tab or a CR is also
// marked "quote prefix", so it stays text even after someone edits the cell (code's condition 19: customers write these fields).
// Phones are text, so the leading 0 stays. The zip is stored (no compression): a few hundred rows are a few hundred KB.

export type Cell = string | number | Date | null | undefined;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ""); // characters XML 1.0 forbids
export const risky = (s: string) => /^[=+\-@\t\r]/.test(s);
const col = (i: number) => { let s = ""; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
// Excel's day number for a date, in Israel's calendar day (the file is read in Israel)
const serial = (d: Date) => {
  const [y, m, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d).split("-").map(Number);
  return Date.UTC(y, m - 1, day) / 864e5 + 25569;
};

export function sheetXml(head: string[], rows: Cell[][], opt: { filter?: boolean } = {}): string {
  const widths = head.map((h, i) => Math.min(60, Math.max(8, h.length + 2, ...rows.map((r) => {
    const v = r[i]; return v instanceof Date ? 11 : v == null ? 0 : String(v).length + 2;
  }))));
  const cell = (v: Cell, r: number, c: number, header = false): string => {
    const ref = col(c) + r;
    if (v == null || v === "") return "";
    if (v instanceof Date) return isNaN(+v) ? "" : `<c r="${ref}" s="2"><v>${serial(v)}</v></c>`;
    if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : "";
    const s = String(v).slice(0, 32000);
    return `<c r="${ref}" t="inlineStr" s="${header ? 1 : risky(s) ? 3 : 0}"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  };
  const last = col(head.length - 1) + (rows.length + 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>`
    + `<row r="1">${head.map((h, i) => cell(h, 1, i, true)).join("")}</row>`
    + rows.map((r, j) => `<row r="${j + 2}">${r.map((v, i) => cell(v, j + 2, i)).join("")}</row>`).join("")
    // printed, a sheet fits the page's width, on its side when it has many columns, with the header row on every page
    + `</sheetData>${opt.filter === false ? "" : `<autoFilter ref="A1:${last}"/>`}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>`
    + `<pageSetup paperSize="9" orientation="${head.length > 6 ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>`
  + `<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>`
  + `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>`
  + `<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf quotePrefix="1" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export type Sheet = { name: string; head: string[]; rows: Cell[][]; filter?: boolean };
export function workbook(sheet: string, head: string[], rows: Cell[][]): Uint8Array { return book([{ name: sheet, head, rows }]); }
// several sheets in one file, in order (the first opens first): the leads file opens on its one-look summary (coordinator 29.12)
export function book(sheets: Sheet[]): Uint8Array {
  const names = sheets.map((x, i) => esc(x.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet" + (i + 1)));
  const q = (i: number) => `'${names[i].replace(/'/g, "''")}'`;
  const defs = sheets.map((x, i) => x.filter === false ? "" : `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q(i)}!$A$1:$${col(x.head.length - 1)}$${x.rows.length + 1}</definedName>`
    + `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${q(i)}!$1:$1</definedName>`).join("");
  const files: [string, string][] = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${defs ? `<definedNames>${defs}</definedNames>` : ""}</workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ...sheets.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(x.head, x.rows, { filter: x.filter })] as [string, string]),
  ];
  return zip(files.map(([n, s]) => [n, new TextEncoder().encode(s)]));
}

// ---- a stored zip (method 0), enough for an .xlsx
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files: [string, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = []; let off = 0;
  const le = (n: number, w: number) => { const a = new Uint8Array(w); for (let i = 0; i < w; i++) a[i] = (n >>> (8 * i)) & 0xff; return a; };
  const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  for (const [name, data] of files) {
    const nm = new TextEncoder().encode(name), crc = crc32(data);
    const common = cat(le(20, 2), le(0x0800, 2), le(0, 2), le(0, 2), le(0x21, 2), le(crc, 4), le(data.length, 4), le(data.length, 4), le(nm.length, 2), le(0, 2));
    const local = cat(le(0x04034b50, 4), common, nm, data);
    central.push(cat(le(0x02014b50, 4), le(20, 2), common, le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), nm));
    parts.push(local); off += local.length;
  }
  const cd = cat(...central);
  return cat(...parts, cd, le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(cd.length, 4), le(off, 4), le(0, 2));
}
