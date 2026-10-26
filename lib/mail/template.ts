/**
 * The editable email text: which placeholders exist, what is wrong with a template, and how one
 * renders to HTML and plain text. Pure, no Node imports: the Emails settings page runs it in the
 * browser for the live preview, the server runs the same code to send.
 */
import { escapeHtml } from "./html.ts";

export const PLACEHOLDERS = ["name", "firstName", "assessmentTitle", "challengeTitle", "deadline", "timeLimit", "link", "inviter", "role", "linkHours", "company", "contactEmail"] as const;
export type Placeholder = (typeof PLACEHOLDERS)[number];
/** Two names for one value: {{challengeTitle}} and {{assessmentTitle}}. */
const ALIASES: Readonly<Partial<Record<Placeholder, Placeholder>>> = { assessmentTitle: "challengeTitle", challengeTitle: "assessmentTitle" };
/** The values of one email; a template may only use the placeholders its email type lists (lib/mail/email-types.ts). */
export type PlaceholderValues = Readonly<Partial<Record<Placeholder, string>>>;

const PLACEHOLDER_PATTERN = /\{\{\s*([A-Za-z]+)\s*\}\}/g;
/** A placeholder, or an email address (written as a mailto link in the HTML). */
const TOKEN_PATTERN = /\{\{\s*([A-Za-z]+)\s*\}\}|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const PARAGRAPH_BREAK = /\n\s*\n/;
/** A whole value that is one email address ({{contactEmail}}): written as a mailto link, like a typed address. */
const EMAIL_VALUE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export const placeholderTag = (name: Placeholder): string => `{{${name}}}`;
const isPlaceholder = (name: string): name is Placeholder => (PLACEHOLDERS as readonly string[]).includes(name);

export const TEMPLATE_MESSAGES = {
  unknown: (name: string, allowed: readonly Placeholder[]) => `{{${name}}} is not available in this email. Use ${allowed.map(placeholderTag).join(", ")}.`,
  unclosed: "A placeholder is not written right. Placeholders look like {{firstName}}.",
  bodyNeedsLink: "The text needs {{link}}, or the button is missing.",
  subjectNoLink: "Leave {{link}} out of the subject; it goes in the text.",
} as const;

/** The placeholders a text uses, each once, in order. Unknown names are left out. */
export function placeholdersIn(text: string): readonly Placeholder[] {
  const names = [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1] ?? "").filter(isPlaceholder);
  return [...new Set(names)];
}

/**
 * Placeholders the email does not have (unknown names, or known ones this email type does not
 * list) and stray braces, each problem once; the message names the `offered` ones. Empty when the text is fine.
 */
export function placeholderProblems(text: string, allowed: readonly Placeholder[] = PLACEHOLDERS, offered: readonly Placeholder[] = allowed): readonly string[] {
  const names = [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1] ?? "");
  const unavailable = names.filter((name) => !(allowed as readonly string[]).includes(name));
  const problems = [...new Set(unavailable)].map((name) => TEMPLATE_MESSAGES.unknown(name, offered));
  const leftover = text.replace(PLACEHOLDER_PATTERN, "");
  return leftover.includes("{{") || leftover.includes("}}") ? [...problems, TEMPLATE_MESSAGES.unclosed] : problems;
}

type Segment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "placeholder"; readonly name: Placeholder }
  | { readonly kind: "email"; readonly address: string };

function tokenSegment(match: RegExpMatchArray): Segment {
  const [whole, name, address] = match;
  if (address !== undefined) return { kind: "email", address };
  return name !== undefined && isPlaceholder(name) ? { kind: "placeholder", name } : { kind: "text", text: whole };
}

/** Splits a paragraph into plain text, placeholders and email addresses. */
function segmentsOf(paragraph: string): readonly Segment[] {
  const matches = [...paragraph.matchAll(TOKEN_PATTERN)];
  const ends = matches.map((match) => (match.index ?? 0) + match[0].length);
  const starts = [0, ...ends];
  const pieces = matches.flatMap((match, index): Segment[] => [{ kind: "text", text: paragraph.slice(starts[index], match.index) }, tokenSegment(match)]);
  const rest: Segment = { kind: "text", text: paragraph.slice(starts.at(-1)) };
  return [...pieces, rest].filter((segment) => segment.kind !== "text" || segment.text !== "");
}

const paragraphsOf = (body: string): readonly string[] => body.replace(/\r\n?/g, "\n").trim().split(PARAGRAPH_BREAK).map((part) => part.trim()).filter((part) => part !== "");
const isLinkLine = (paragraph: string): boolean => paragraph.replace(/\s+/g, "") === placeholderTag("link");

/** A placeholder without a value (or its alias's) stays as typed, so a gap is visible instead of silent. */
function valueOf(values: PlaceholderValues, name: Placeholder): string {
  const alias = ALIASES[name];
  return values[name] ?? (alias === undefined ? undefined : values[alias]) ?? placeholderTag(name);
}

export interface HtmlParts {
  /** The HTML of the button, given the escaped link. */
  readonly button: (escapedLink: string) => string;
  /** One paragraph, given its inner HTML. */
  readonly paragraph: (innerHtml: string) => string;
  /** One inline link, given its escaped href and escaped text. */
  readonly anchor: (escapedHref: string, escapedText: string) => string;
}

function segmentHtml(segment: Segment, values: PlaceholderValues, parts: HtmlParts): string {
  if (segment.kind === "text") return escapeHtml(segment.text).replaceAll("\n", "<br>");
  if (segment.kind === "email") return parts.anchor(escapeHtml(`mailto:${segment.address}`), escapeHtml(segment.address));
  const value = valueOf(values, segment.name);
  if (segment.name === "link") return parts.anchor(escapeHtml(value), escapeHtml(value));
  return EMAIL_VALUE.test(value) ? parts.anchor(escapeHtml(`mailto:${value}`), escapeHtml(value)) : escapeHtml(value);
}

/** The body as HTML: every value escaped, a line holding only {{link}} becomes the button. */
export function bodyHtml(body: string, values: PlaceholderValues, parts: HtmlParts): string {
  return paragraphsOf(body)
    .map((paragraph) => (isLinkLine(paragraph) ? parts.button(escapeHtml(valueOf(values, "link"))) : parts.paragraph(segmentsOf(paragraph).map((segment) => segmentHtml(segment, values, parts)).join(""))))
    .join("");
}

export const fill = (text: string, values: PlaceholderValues): string =>
  text.replace(PLACEHOLDER_PATTERN, (whole, name: string) => (isPlaceholder(name) ? valueOf(values, name) : whole));

/** The body as plain text; a line holding only {{link}} becomes "<button label>: <link>". */
export function bodyText(body: string, values: PlaceholderValues, buttonLabel: string): string {
  return paragraphsOf(body)
    .map((paragraph) => (isLinkLine(paragraph) ? `${buttonLabel}: ${valueOf(values, "link")}` : fill(paragraph, values)))
    .join("\n\n");
}

/** The subject on one line: values filled in, line breaks and runs of spaces collapsed. */
export function subjectText(subject: string, values: PlaceholderValues): string {
  return fill(subject, values).replace(/\s+/g, " ").trim();
}
