/**
 * The page the proxy answers a refused cross-site write with (Chrome walkthrough 3, #22): the login's
 * blue look, the sentence and "Back to the login", in plain HTML (the proxy renders no React).
 */
import { LOGIN_PATH } from "../team/auth-paths.ts";

export const REFUSAL_TITLE = "Request refused · Coding Assessment";
export const REFUSAL_TEXT = "This form was sent from another site or an old tab, so it was refused to keep your account safe. Open the login again and try once more.";

export function refusalPage(): string {
  return [
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
    `<title>${REFUSAL_TITLE}</title>`,
    "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#2442D4;color:#fff;font:15px/1.5 Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}main{max-width:320px;padding:24px;text-align:center}h1{font-size:18px;margin:0 0 12px}a{color:#fff}</style>",
    "</head><body><main><h1>Request refused</h1>",
    `<p>${REFUSAL_TEXT}</p><p><a href="${LOGIN_PATH}">Back to the login</a></p>`,
    "</main></body></html>",
  ].join("");
}
