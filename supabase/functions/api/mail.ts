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
// (27.12 night, spec) design's direction 2 (ui/v2.css): paper page, hairline rows instead of boxes, plain headings, softer buttons
export const PAGE = "#FBF9F5", CARD = "#FFFFFF", LINE = "#EBE8E3", GOLD = "#B18E66";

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
[style*="${LINE}"]{border-color:#3A3631!important}
[style*="border:2px dashed #8a3b12"]{border-color:#F2A882!important}
[style*="border-right:1px solid #D3CEC5"]{border-color:#4A453E!important}
[style*="border:1px solid #7E6039"]{border-color:#D9BC95!important}
a{color:#D9BC95}
}`;

// The mail loads no web font: a font link would have every customer's mail app call an outside server when the mail
// is opened (code review, 13.12). Heebo shows where it is installed; everyone else gets Arial, which reads close in
// Hebrew. Outlook for Windows would fall back to Times New Roman once a font it lacks is named, so it gets Arial on
// every element instead (the <!--[if mso]> style).
export const FONT = "Heebo,Arial,Helvetica,sans-serif";
const MSO = `<!--[if mso]><style>body,table,td,div,p,a,span,h1,h2,li{font-family:Arial,Helvetica,sans-serif!important}table{border-collapse:collapse}.cz-card{border:none!important;padding:0!important}</style><![endif]-->`;
// invisible characters after the hidden first line, so the inbox list shows that line alone, not the mail's text after it
const PREVIEW_PAD = "&#847;&zwnj;&nbsp;".repeat(60);

// A link with no colour of its own gets the brand gold inline: the <style> block's a{color} is lost where a mail app drops
// the block (the Gmail app with an Outlook, Yahoo or work address), and the phone or WhatsApp link would show browser blue
// there (design, mail render check 13.12). Inline, the dark rules above still find it by its colour.
export const LINK = "#7E6039";
export function linkColour(html: string): string {
  return html.replace(/<a href="([^"]*)">/g, (_m, href) => `<a href="${href}" style="color:${LINK}">`);
}

// the whole mail: page, card, and the hidden first line inbox lists show under the subject
export function mailShell(inner: string, preview = "", width = 600): string {
  const hidden = preview ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff;mso-hide:all">${preview}${PREVIEW_PAD}</div>` : "";
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>${DARK}</style>${MSO}</head>`
    + `<body dir="rtl" style="margin:0;padding:0;background:${PAGE};-webkit-text-size-adjust:100%">${hidden}`
    + `<table role="presentation" class="cz-page" dir="rtl" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE};border-collapse:collapse"><tr><td align="center" style="padding:16px 8px">`
    + `<!--[if mso]><table role="presentation" width="${width}" align="center" cellpadding="0" cellspacing="0"><tr><td dir="rtl" bgcolor="${CARD}" style="padding:28px 22px;background:${CARD};text-align:right"><![endif]-->`
    + `<div class="cz-card" dir="rtl" lang="he" style="font-family:${FONT};font-size:16px;line-height:1.6;color:#1F1F1F;max-width:${width}px;margin:0 auto;padding:28px 22px;text-align:right;direction:rtl;background:${CARD};border:1px solid ${LINE};border-radius:24px">`
    + linkColour(inner)
    + `</div><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}

// The picture, full card width and centred. width= is for Outlook for Windows, which reads only the attribute: the
// card's inner width there (600 less the 18px sides). Everywhere else the style makes it fill the card.
// When pictures are blocked (Outlook by default, Gmail when asked), the alt text shows in the mail's font and grey on
// a soft gold box, so the space reads as a picture that hasn't loaded rather than a broken one.
// src and alt must already be escaped (esc()): they go into the attribute as they are.
export function mailPicture(src: string, alt: string, radius = 14): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 8px"><tr><td align="center">`
    + `<img src="${src}" alt="${alt}" width="${600 - 44 - 2}" style="display:block;width:100%;max-width:100%;height:auto;margin:0 auto;border:0;border-radius:${radius}px;background:#F3ECE2;font-family:${FONT};font-size:14px;line-height:1.4;color:#6B6863;text-align:center"></td></tr></table>`;
}

// A boxed block (a soft gold note, a warning, the customer's own words): a one-cell table, not a padded <p> or <div>,
// because Outlook for Windows keeps padding and a background colour only on table cells, and the text would touch the
// box's edges there. The style keeps the exact inline colours the dark rules look for; its margin moves to the table.
// inner is HTML that is already escaped.
export function mailBox(style: string, inner: string): string {
  const margin = (style.match(/(?:^|;)\s*margin:([^;]*)/) || [])[1] || "0 0 18px";
  const rest = style.replace(/(^|;)\s*margin:[^;]*/, "").replace(/^;+/, "");
  const bg = (rest.match(/background:(#[0-9A-Fa-f]{3,6})\b/) || [])[1];
  const centre = /text-align:center/.test(rest);
  return `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;clear:both;margin:${margin}"><tr><td dir="rtl" align="${centre ? "center" : "right"}"${bg ? ` bgcolor="${bg}"` : ""} style="${rest}${centre ? "" : ";text-align:right"}">${inner}</td></tr></table>`;
}

// the brand line at the top of every mail: CAESAR in the logo's serif, then the Hebrew name in gold
export function mailHeader(sub: string, below = false): string {
  return `<p style="margin:0 0 22px;padding-bottom:16px;border-bottom:1px solid ${LINE}"><span dir="ltr" style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:3px;color:#1F1F1F">CAESAR</span>`
    + (below ? `<br><span style="color:#7E6039;font-weight:bold;font-size:14px">${sub}</span>` : `<span style="color:#7E6039;font-weight:bold;margin-right:10px;padding-right:10px;border-right:1px solid #D3CEC5">${sub}</span>`) + `</p>`;
}

// a tappable button that holds up in Outlook for Windows: the colour sits on a table cell (bgcolor), the link fills it (44px tall)
export function mailButton(href: string, label: string, gold: boolean): string {
  const bg = gold ? GOLD : "#FFFFFF";
  return `<td style="padding:0 0 0 8px"><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td align="center" bgcolor="${bg}" style="background:${bg};border:1px solid ${GOLD};border-radius:14px;mso-padding-alt:13px 20px">`
    + `<a href="${href}" style="display:inline-block;min-width:96px;padding:13px 20px;border-radius:14px;font-family:${FONT};font-weight:bold;font-size:16px;line-height:22px;text-align:center;text-decoration:none;${gold ? "color:#1E1710" : "color:#1F1F1F"}">${label}</a></td></tr></table></td>`;
}

// a section title: plain and a little larger, with room above it, like the headings in the app's direction 2 (no gold bar)
export function mailTitle(inner: string, size = 19): string {
  return `<h2 style="clear:both;font-size:${size + 1}px;line-height:1.3;font-weight:bold;margin:26px 0 8px;padding:0">${inner}</h2>`;
}

// label and value pairs as two columns, so the eye runs down the values: grey label on the start side, value beside it.
// rows hold HTML that is already escaped. A table, not floats or flex, so Outlook for Windows keeps the columns.
// (24.12) a value cell wraps a long unbroken address, email or name, so the mail never grows wider than a phone
export function mailFacts(rows: [string, string][], boxed = false): string {
  const t = `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;text-align:right">`
    + rows.map(([k, v]) => `<tr><td align="right" valign="top" width="1%" style="padding:10px 0 10px 16px;border-bottom:1px solid ${LINE};color:#6B6863;font-size:14px;white-space:nowrap">${k}</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid ${LINE};font-weight:bold;overflow-wrap:anywhere;word-break:break-word">${v}</td></tr>`).join("")
    + `</table>`;
  void boxed; // (27.12 night) hairline rows on the card itself in both cases; the soft gold box is gone with direction 2
  return `<div style="margin:0 0 18px">${t}</div>`;
}
