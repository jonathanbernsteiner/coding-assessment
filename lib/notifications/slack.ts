/** Slack incoming webhooks: which URLs we accept, how they are shown, and posting one message. */
import { NotificationSendError } from "./errors.ts";

const SLACK_HOST = "hooks.slack.com";
const SLACK_PATH_PREFIX = "/services/";
const MAX_WEBHOOK_LENGTH = 500;
const HINT_CHARS = 4;
const POST_TIMEOUT_MS = 10_000;
const MAX_DETAIL_CHARS = 200;

/** Only https://hooks.slack.com/services/...: the server never posts anywhere else. */
export function isSlackWebhookUrl(raw: string): boolean {
  if (raw.length > MAX_WEBHOOK_LENGTH || !URL.canParse(raw)) return false;
  const url = new URL(raw);
  const isPlain = url.username === "" && url.password === "" && url.port === "" && url.search === "" && url.hash === "";
  return url.protocol === "https:" && url.hostname === SLACK_HOST && url.pathname.startsWith(SLACK_PATH_PREFIX) && url.pathname.length > SLACK_PATH_PREFIX.length && isPlain;
}

/** What the settings page shows of a saved webhook: never the secret part. */
export function webhookHint(url: string): string {
  return `${SLACK_HOST}${SLACK_PATH_PREFIX}…${url.slice(-HINT_CHARS)}`;
}

const SLACK_ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };

/** Slack's own escaping for message text (https://api.slack.com/reference/surfaces/formatting#escaping). */
export function escapeSlack(text: string): string {
  return text.replace(/[&<>]/g, (char) => SLACK_ESCAPES[char] ?? char);
}

/** Posts one message. Throws NotificationSendError with Slack's short answer (never the URL). */
export async function postToSlack(webhookUrl: string, text: string, send: typeof fetch): Promise<void> {
  if (!isSlackWebhookUrl(webhookUrl)) throw new NotificationSendError("The saved Slack webhook is not a Slack URL");
  const response = await send(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    redirect: "error",
    signal: AbortSignal.timeout(POST_TIMEOUT_MS),
  }).catch((error: unknown) => {
    throw new NotificationSendError("Slack could not be reached", { cause: error });
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, MAX_DETAIL_CHARS);
    throw new NotificationSendError(`Slack answered HTTP ${response.status}: ${detail}`);
  }
}
