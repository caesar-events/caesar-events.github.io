// The look every mail shares: the rep's and customer's spec mails (deliver.ts) and the sign-up code (verify.ts).
// No imports, so it is testable on its own and the deploy only needs this file next to the others.
//
// Why it is built like this (checked in saved HTML, tools/preview/mail):
// - A whole document with a warm page and a white card, like the app. The page and the card carry their colour as
//   bgcolor and inline style, so a dark mail window never shows dark text on dark (Gmail, Yahoo, older Outlook).
// - Outlook for Windows ignores max-width and rounded corners, so the card sits in a fixed 600px table there (the
//   <!--[if mso]> part) and keeps square corners; buttons are table cells with bgcolor, so their colour holds too.
// - Mail apps that honour dark mode (Apple Mail, Outlook for Mac, iOS and Outlook.com) get our own dark colours from
//   the <style> block. The rules find the inline colours by attribute, so the HTML stays plain inline styles, which is
//   all Gmail on a phone keeps. Gmail ignores the block and darkens the mail itself; the colours are picked to survive that.
export const PAGE = "#F7F5F1", CARD = "#FFFFFF", LINE = "#E6E2DB", GOLD = "#B18E66";

const DARK = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
a{color:#7E6039}
@media (prefers-color-scheme: dark){
.cz-page,.cz-page>tbody>tr>td{background:#141311!important}
.cz-card{background:#211F1C!important;border-color:#3A3631!important;color:#F2EFEA!important}
[style*="color:#1F1F1F"]{color:#F2EFEA!important}
[style*="color:#6B6863"]{color:#B5AEA4!important}
[style*="color:#7E6039"]{color:#D9BC95!important}
[style*="color:#8a3b12"]{color:#F2A882!important}
[style*="background:#F3ECE2"]{background:#2E2A24!important}
[style*="background:#fdeee6"]{background:#3A241A!important}
[style*="background:#fff;"],[style*="background:#FFFFFF"]{background:#211F1C!important}
[style*="#E6E2DB"]{border-color:#3A3631!important}
[style*="border:2px dashed #8a3b12"]{border-color:#F2A882!important}
[style*="border-right:1px solid #D3CEC5"]{border-color:#4A453E!important}
[style*="border:1px solid #7E6039"]{border-color:#D9BC95!important}
a{color:#D9BC95}
}`;

// the whole mail: page, card, and the hidden first line inbox lists show under the subject
export function mailShell(inner: string, preview = "", width = 600): string {
  const hidden = preview ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff">${preview}</div>` : "";
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>${DARK}</style></head>`
    + `<body style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%">${hidden}`
    + `<table role="presentation" class="cz-page" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE};border-collapse:collapse"><tr><td align="center" style="padding:16px 8px">`
    + `<!--[if mso]><table role="presentation" width="${width}" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->`
    + `<div class="cz-card" dir="rtl" lang="he" style="font-family:Heebo,Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#1F1F1F;max-width:${width}px;margin:0 auto;padding:20px 18px;text-align:right;direction:rtl;background:${CARD};border:1px solid ${LINE};border-radius:16px">`
    + inner
    + `</div><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}

// the brand line at the top of every mail: CAESAR in the logo's serif, then the Hebrew name in gold
export function mailHeader(sub: string, below = false): string {
  return `<p style="margin:0 0 16px;padding-bottom:12px;border-bottom:2px solid ${GOLD}"><span dir="ltr" style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:3px;color:#1F1F1F">CAESAR</span>`
    + (below ? `<br><span style="color:#7E6039;font-weight:bold;font-size:14px">${sub}</span>` : `<span style="color:#7E6039;font-weight:bold;margin-right:10px;padding-right:10px;border-right:1px solid #D3CEC5">${sub}</span>`) + `</p>`;
}

// a tappable button that holds up in Outlook for Windows: the colour sits on a table cell (bgcolor), the link fills it (44px tall)
export function mailButton(href: string, label: string, gold: boolean): string {
  const bg = gold ? GOLD : "#FFFFFF";
  return `<td style="padding:0 0 0 8px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="center" bgcolor="${bg}" style="background:${bg};border:1px solid ${GOLD};border-radius:99px">`
    + `<a href="${href}" style="display:inline-block;min-width:96px;padding:11px 18px;border-radius:99px;font-family:Heebo,Arial,Helvetica,sans-serif;font-weight:bold;font-size:16px;line-height:22px;text-align:center;text-decoration:none;${gold ? "color:#1E1710" : "color:#1F1F1F"}">${label}</a></td></tr></table></td>`;
}

// a section title with the gold bar on its start side, like the headings in the app (h3.cat). Physical side (right),
// because Gmail drops logical CSS.
export function mailTitle(inner: string, size = 17): string {
  return `<h2 style="clear:both;font-size:${size}px;line-height:1.35;margin:0 0 8px;padding-right:9px;border-right:3px solid ${GOLD}">${inner}</h2>`;
}

// label and value pairs as two columns, so the eye runs down the values: grey label on the start side, value beside it.
// rows hold HTML that is already escaped. A table, not floats or flex, so Outlook for Windows keeps the columns.
export function mailFacts(rows: [string, string][], boxed = false): string {
  const t = `<table role="presentation" dir="rtl" align="right" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;text-align:right">`
    + rows.map(([k, v]) => `<tr><td align="right" valign="top" width="1%" style="padding:3px 0 3px 14px;color:#6B6863;font-size:14px;white-space:nowrap">${k}</td><td align="right" valign="top" style="padding:3px 0">${v}</td></tr>`).join("")
    + `</table>`;
  return boxed
    ? `<div style="margin:0 0 18px;padding:10px 14px;background:#F3ECE2;border-radius:12px">${t}</div>`
    : `<div style="margin:0 0 18px">${t}</div>`;
}
