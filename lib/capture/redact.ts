/**
 * Masks what looks like a secret in a terminal command, an AI prompt or a tool call's input before
 * anyone sees or stores it: credentials in a URL (`postgres://u:p@`), an Authorization header (Basic,
 * Bearer, Token), `-u user:pass`, mysql's `-pSECRET`, a value after --token / --api-key / --password,
 * a value assigned to a name that says it holds a secret (`API_KEY=…`, `DB_PASSWORD = "…"`), and the
 * token shapes of the common providers (OpenAI and Anthropic, GitHub, GitLab, Slack, AWS, Google,
 * Stripe, Hugging Face, npm). A candidate signs their AI tools in with their own accounts; their keys
 * are none of the team's business. Pure.
 *
 * Every pattern runs in linear time: what must follow a repeated part is
 * bounded, and the assignment names are read by a scanner instead of one pattern.
 */
export const SECRET_MASK = "•••";

/** A stored line is cut to this, and masking reads no further (plus a margin): no terminal line is shown longer. */
export const MAX_MASKED_LINE_CHARS = 2_000;
const ELLIPSIS = "…";
/** Longest quoted or spaced value read as one secret; a longer one is no literal anyone typed. */
const MAX_VALUE_CHARS = 512;

type Replace = (match: string, ...groups: (string | undefined)[]) => string;

interface Rule {
  readonly pattern: RegExp;
  readonly replace: Replace;
  /** The rule runs only when this matches the text (mysql's -p means a password nowhere else). */
  readonly when?: RegExp;
}

const masked = (prefix: string | undefined) => `${prefix ?? ""}${SECRET_MASK}`;
const ONLY_DIGITS = /^\d+$/;
const LONG_TOKEN = /^[A-Za-z0-9._~+/=-]{16,}$/;

const RULES: readonly Rule[] = [
  // scheme://user:password@host: the user stays, the password goes.
  { pattern: /(:\/\/[^\s:@/]{0,256}:)[^\s@/]{1,256}@/g, replace: (_, prefix) => `${masked(prefix)}@` },
  // Authorization: Basic …, "authorization": "Bearer …", or a bare long credential after the colon.
  {
    pattern: /(\bAuthorization["']?[ \t]{0,8}:[ \t]{0,8}["']?)((?:Basic|Bearer|Token|Digest)[ \t]{1,8})?([^\s"'`,;]{1,512})/gi,
    replace: (match, head, scheme, value) => (scheme !== undefined || LONG_TOKEN.test(value ?? "") ? masked(`${head ?? ""}${scheme ?? ""}`) : match),
  },
  { pattern: /\b(Bearer[ \t]{1,8})[A-Za-z0-9._~+/=-]{8,}/gi, replace: (_, prefix) => masked(prefix) },
  // curl -u user:pass, --user=user:pass; a uid:gid (docker -u 1000:1000) or a URL (-u redis://…) is no password.
  {
    pattern: /((?:^|[ \t])(?:-u|--user)(?:[ \t]{1,8}|=)["']?[^\s:"'@]{1,256}:)(?!\/\/)([^\s"'@]{1,256})/g,
    replace: (match, prefix, secret) => (ONLY_DIGITS.test(secret ?? "") ? match : masked(prefix)),
  },
  // --token value, --api-key=value, --password "value".
  {
    pattern: /(--?(?:api[-_]?key|access[-_]token|auth[-_]token|token|password|passwd|secret)(?:=|[ \t]{1,8}))(?:"[^"\n]{0,512}"|'[^'\n]{0,512}'|\S+)/gi,
    replace: (_, prefix) => masked(prefix),
  },
  // mysql -uroot -pSECRET: the password glued to -p.
  { when: /\b(?:mysql|mysqldump|mysqladmin|mariadb)\b/, pattern: /([ \t]-p)[^\s-]\S*/g, replace: (_, prefix) => masked(prefix) },
];

/** Token shapes that are a secret wherever they appear. */
const TOKEN_SHAPES: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{12,}/g,
  /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g,
  /\bxapp-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bhf_[A-Za-z0-9]{30,}/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
];

/** The last word of a name ends with one of these: API_KEY's "key" needs a qualifier, see isSecretName. */
const SECRET_WORD = /(?:password|passwd|passphrase|secret|token|credentials?|apikey|accesskey|secretkey|privatekey)$/;
/** "<qualifier>Key" holds a secret: apiKey, secret_key, AWS_ACCESS_KEY; a cacheKey or sortKey does not. */
const KEY_QUALIFIERS: ReadonlySet<string> = new Set(["api", "secret", "access", "private", "signing", "encryption", "master", "client", "service", "auth", "license", "app"]);
const UPPER_SNAKE = /^[A-Z][A-Z0-9_]*$/;
const CAMEL_HUMP = /([a-z0-9])([A-Z])/g;

/** True when the name says it holds a secret: OPENAI_API_KEY, GITHUB_TOKEN, db_password, PGPASSWORD, apiKey. */
export function isSecretName(name: string): boolean {
  const words = name.replace(CAMEL_HUMP, "$1_$2").toLowerCase().split("_").filter((word) => word !== "");
  const last = words.at(-1) ?? "";
  if (SECRET_WORD.test(last)) return true;
  if (last !== "key") return false;
  // An environment variable ending in _KEY (STRIPE_KEY, DEPLOY_KEY) is a secret; in code only a qualified key is.
  return UPPER_SNAKE.test(name) || KEY_QUALIFIERS.has(words.at(-2) ?? "");
}

/**
 * NAME=, NAME = (not ==, =>, =~) where the name ends in a secret word; isSecretName then decides. The
 * lookbehind keeps it linear: the name is never scanned again for a word inside it (the old pattern was).
 */
const ASSIGNMENT = /\b([A-Za-z_][A-Za-z0-9_]{0,127}(?<=key|token|secret|passwd|password|passphrase|credentials?))([ \t]{0,8})=(?![=>~])([ \t]{0,8})/gi;
const QUOTED_VALUE = new RegExp(`"[^"\\n]{0,${MAX_VALUE_CHARS}}"|'[^'\\n]{0,${MAX_VALUE_CHARS}}'`, "y");
/** Glued to its name (shell): anything up to the next space. */
const GLUED_VALUE = /\S+/y;
/** Spaced (a config line, code): a literal, not a call or an index (API_KEY = os.environ["X"] stays). */
const SPACED_VALUE = new RegExp(`[^\\s"'\`;,()[\\]{}]{1,${MAX_VALUE_CHARS}}(?=[\\s;,]|$)`, "y");

/** The end of the value at `at`, or null when none that should be masked starts there. */
function valueEnd(text: string, at: number, isSpaced: boolean, name: string): number | null {
  const shapes = isSpaced && !UPPER_SNAKE.test(name) ? [QUOTED_VALUE] : [QUOTED_VALUE, isSpaced ? SPACED_VALUE : GLUED_VALUE];
  for (const shape of shapes) {
    shape.lastIndex = at;
    if (shape.test(text)) return shape.lastIndex;
  }
  return null;
}

/**
 * Masks the value of every secret-named assignment. A scanner, not one pattern: after a name that
 * holds no secret (cacheKey=) it goes on right behind the "=", so cacheKey=API_KEY=x still masks x.
 */
function maskAssignments(text: string): string {
  const assignment = new RegExp(ASSIGNMENT.source, ASSIGNMENT.flags);
  const parts: string[] = [];
  let copied = 0;
  for (let match = assignment.exec(text); match !== null; match = assignment.exec(text)) {
    const [whole, name = "", before = "", after = ""] = match;
    if (!isSecretName(name)) continue;
    const start = match.index + whole.length;
    const end = valueEnd(text, start, before !== "" || after !== "", name);
    if (end === null) continue;
    parts.push(text.slice(copied, start), SECRET_MASK);
    copied = end;
    assignment.lastIndex = end;
  }
  parts.push(text.slice(copied));
  return parts.join("");
}

/** The text with every secret it shows masked. Linear in the length of the text. */
export function redactSecrets(text: string): string {
  const ruled = RULES.reduce((current, rule) => (rule.when !== undefined && !rule.when.test(current) ? current : current.replace(rule.pattern, rule.replace)), text);
  return TOKEN_SHAPES.reduce((current, shape) => current.replace(shape, SECRET_MASK), maskAssignments(ruled));
}

/** Read past a cut before masking, so a secret that runs across the cut is still recognised whole. */
const MASK_MARGIN_CHARS = 2 * MAX_VALUE_CHARS;

/**
 * The first `keep` characters of the text with every secret masked (plus a margin the caller cuts
 * off): masking never reads more than that, however long the text a candidate typed.
 */
export const redactPrefix = (text: string, keep: number): string => redactSecrets(text.length <= keep + MASK_MARGIN_CHARS ? text : text.slice(0, keep + MASK_MARGIN_CHARS));

const cutLine = (line: string): string => (line.length <= MAX_MASKED_LINE_CHARS ? line : `${line.slice(0, MAX_MASKED_LINE_CHARS - ELLIPSIS.length)}${ELLIPSIS}`);

/** Every line of a capture text masked and cut: what is stored at submit never holds more than the page shows. */
export const redactLines = (text: string): string => text.split("\n").map((line) => cutLine(redactPrefix(line, MAX_MASKED_LINE_CHARS))).join("\n");
