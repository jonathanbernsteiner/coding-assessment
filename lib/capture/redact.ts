/**
 * Masks what looks like a secret in a terminal command before anyone sees or stores it: a value
 * assigned to a *_KEY / *_TOKEN / *_SECRET / *PASSWORD name, a value after --token / --api-key /
 * --password, a Bearer header, and the token shapes of the common providers (OpenAI and Anthropic
 * keys, GitHub, Slack, AWS, Google). A candidate signs their AI tools in with their own accounts;
 * their keys are none of the team's business. Pure.
 */
export const SECRET_MASK = "•••";

/** NAME=value where the name says it holds a secret; the value quoted or up to the next space. */
const SECRET_ASSIGNMENT = /\b([A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?)[A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/gi;
/** --token value, --api-key=value, --password value. */
const SECRET_FLAG = /(--?(?:api[-_]?key|token|password|passwd|secret)(?:=|\s+))("[^"]*"|'[^']*'|\S+)/gi;
const BEARER = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi;
const TOKEN_SHAPES: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{12,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
];

export function redactSecrets(text: string): string {
  const named = text
    .replace(SECRET_ASSIGNMENT, (_, name: string) => `${name}=${SECRET_MASK}`)
    .replace(SECRET_FLAG, (_, flag: string) => `${flag}${SECRET_MASK}`)
    .replace(BEARER, (_, bearer: string) => `${bearer}${SECRET_MASK}`);
  return TOKEN_SHAPES.reduce((masked, shape) => masked.replace(shape, SECRET_MASK), named);
}

/** Every line of a capture text masked: what is stored at submit never holds more than the page shows. */
export const redactLines = (text: string): string => text.split("\n").map(redactSecrets).join("\n");
