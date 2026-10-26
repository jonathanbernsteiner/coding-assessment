/** The card has the candidate pages' 8 px corners. Pure: also renders the live preview on Settings > Emails. */
import type { EmailTemplate } from "./email-types.ts";
import { escapeHtml } from "./html.ts";
import { bodyHtml, bodyText, type HtmlParts, type PlaceholderValues, subjectText } from "./template.ts";

/** Design tokens: bg.subtle, surface, fg, fg.muted, border, blue.solid. */
const COLORS = { page: "#fbfaf9", card: "#ffffff", text: "#09090b", muted: "#899194", border: "#ebe9e7", accent: "#2442d4", accentText: "#ffffff" } as const;
const FONT = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
/**
 * Inter from the app itself (`public/fonts/inter-latin.woff2`, served with CORS for mail apps), where
 * the mail app loads web fonts (Apple Mail, iOS); the system sans elsewhere. Not Google Fonts: the
 * app's CSP allows fonts from 'self' only, and the Settings preview runs under it.
 */
const FONT_PATH = "/fonts/inter-latin.woff2";
const fontFace = (origin: string) =>
  `<style>@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url(${escapeHtml(origin)}${FONT_PATH}) format("woff2")}</style>`;
/** 14 px 500, 4 px corners, 10 px 16 px. */
const BUTTON_STYLE = `display:inline-block;background:${COLORS.accent};color:${COLORS.accentText};text-decoration:none;font-weight:500;font-size:14px;line-height:20px;padding:10px 16px;border-radius:4px;font-family:${FONT}`;

const partsWith = (buttonLabel: string): HtmlParts => ({
  button: (link) => `<p style="margin:8px 0 24px"><a href="${link}" style="${BUTTON_STYLE}">${escapeHtml(buttonLabel)}</a></p>`,
  paragraph: (inner) => `<p style="margin:0 0 16px;color:${COLORS.text};font-size:14px;line-height:22px">${inner}</p>`,
  anchor: (href, text) => `<a href="${href}" style="color:${COLORS.accent};text-decoration:underline">${text}</a>`,
});

export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

/** Who the email says it comes from: the logo (or the company in words without one) and the footer line. */
export interface EmailFrame {
  /** The company: the logo's alt text, and the brand line when there is no logo. */
  readonly brand: string;
  /** The footer under the card, placeholders already filled ("Sent by Coding Assessment"). */
  readonly footer: string;
  /** The app's address, for the logo and the font; null shows the brand in words and the system font. */
  readonly origin: string | null;
}

/** The app's address, taken from the email's own link (every email has one); null when that is not a web address. */
export function appOriginOf(link: string | undefined): string | null {
  if (link === undefined || !URL.canParse(link)) return null;
  const { protocol, origin } = new URL(link);
  return protocol === "https:" || protocol === "http:" ? origin : null;
}

function brandHtml(frame: EmailFrame): string {
  return `<span style="font-weight:600;font-size:18px;line-height:24px;color:${COLORS.text}">${escapeHtml(frame.brand)}</span>`;
}

/** Table layout and inline styles: what email clients render reliably. */
function htmlOf(subject: string, body: string, frame: EmailFrame): string {
  return [
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${frame.origin === null ? "" : fontFace(frame.origin)}<title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:0;background:${COLORS.page};font-family:${FONT};color:${COLORS.text}">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};padding:32px 16px"><tr><td align="center">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">`,
    `<tr><td style="padding:0 0 20px">${brandHtml(frame)}</td></tr>`,
    `<tr><td style="background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:8px;padding:28px 28px 12px;font-family:${FONT}">${body}</td></tr>`,
    `<tr><td style="padding:16px 0 0;color:${COLORS.muted};font-size:12px;line-height:18px;font-family:${FONT}">${escapeHtml(frame.footer)}</td></tr>`,
    `</table></td></tr></table></body></html>`,
  ].join("");
}

/** One email from a template and one recipient's values: subject, HTML and plain text. The template names its button. */
export function renderEmail(template: EmailTemplate, values: PlaceholderValues, frame: EmailFrame): RenderedEmail {
  const subject = subjectText(template.subject, values);
  const html = htmlOf(subject, bodyHtml(template.body, values, partsWith(template.buttonLabel)), frame);
  const text = `${[bodyText(template.body, values, template.buttonLabel), frame.footer].join("\n\n")}\n`;
  return { subject, html, text };
}
