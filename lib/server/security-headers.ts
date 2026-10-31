/**
 * The response headers every page and route gets. The fixed ones come from next.config.ts; the
 * Content-Security-Policy is set per request by proxy.ts, because its script-src carries a fresh
 * nonce: Next.js reads it from the request's policy and puts it on its own scripts, and
 * 'strict-dynamic' lets the scripts those load run too. No inline script runs without the nonce.
 * Besides that the policy keeps what the app needs and no more: our own styles (inline styles stay
 * allowed), the browser VS Code from Vercel Sandbox in an iframe, walkthrough videos from Supabase
 * Storage and recording in the page itself (camera, microphone, screen). Nothing may frame our pages but us.
 */

/** Vercel Sandbox serves each workspace's VS Code on <id>.vercel.run. */
const SANDBOX_ORIGIN = "https://*.vercel.run";
/** Used when SUPABASE_URL is not known at build time. */
const SUPABASE_FALLBACK = "https://*.supabase.co";
/** The Vercel toolbar on Preview deployments (vercel.com/docs/vercel-toolbar). */
const VERCEL_LIVE = "https://vercel.live";
const TWO_YEARS_SECONDS = 63_072_000;

export interface SecurityHeaderOptions {
  /** next dev: React refresh needs eval and a websocket. */
  readonly isDev: boolean;
  /** VERCEL_ENV=preview: the Vercel toolbar may load. */
  readonly isPreview: boolean;
  /** SUPABASE_URL, for videos (signed URLs) and direct zip uploads. */
  readonly supabaseUrl: string | undefined;
}

export interface PolicyOptions extends SecurityHeaderOptions {
  /** This response's script nonce (newNonce()). */
  readonly nonce: string;
}

/** 128 random bits per response, base64: what the policy and Next.js's script tags carry. */
const NONCE_BYTES = 16;

export function newNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(NONCE_BYTES))));
}

/** The settings the policy depends on, from the server's environment. */
export function policyOptionsFromEnv(env: Readonly<Record<string, string | undefined>> = process.env): SecurityHeaderOptions {
  return { isDev: env.NODE_ENV === "development", isPreview: env.VERCEL_ENV === "preview", supabaseUrl: env.SUPABASE_URL };
}

export interface Header {
  readonly key: string;
  readonly value: string;
}

function supabaseOrigin(url: string | undefined): string {
  if (url === undefined || url === "") return SUPABASE_FALLBACK;
  try {
    return new URL(url).origin;
  } catch {
    return SUPABASE_FALLBACK;
  }
}

const join = (sources: readonly (string | false)[]) => sources.filter((source) => source !== false).join(" ");

/**
 * script-src: only scripts with this response's nonce, and what they load ('strict-dynamic'; browsers
 * that know it ignore 'self' and the host, which stay for older ones). No 'unsafe-inline'.
 */
export function contentSecurityPolicy({ isDev, isPreview, supabaseUrl, nonce }: PolicyOptions): string {
  const storage = supabaseOrigin(supabaseUrl);
  const directives: Readonly<Record<string, string>> = {
    "default-src": "'self'",
    "script-src": join(["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", isDev && "'unsafe-eval'", isPreview && VERCEL_LIVE]),
    "style-src": "'self' 'unsafe-inline'",
    "img-src": join(["'self'", "data:", "blob:", isPreview && `${VERCEL_LIVE} https://vercel.com`]),
    "font-src": join(["'self'", "data:", isPreview && `${VERCEL_LIVE} https://assets.vercel.com`]),
    "media-src": join(["'self'", "blob:", storage]),
    "connect-src": join(["'self'", storage, isDev && "ws:", isPreview && `${VERCEL_LIVE} wss://ws-us3.pusher.com`]),
    "frame-src": join(["'self'", SANDBOX_ORIGIN, isPreview && VERCEL_LIVE]),
    "worker-src": "'self' blob:",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'self'",
  };
  return Object.entries(directives).map(([name, value]) => `${name} ${value}`).join("; ");
}

/**
 * The email preview (/r/invites/<id>/email) shows owner-edited HTML on our origin: sandboxed (no
 * script, no form, its own opaque origin), only images, inline styles and fonts. The proxy sends it
 * there instead of the page policy (security review, finding 15).
 */
export const EMAIL_PREVIEW_CSP = "sandbox; default-src 'none'; img-src 'self' data: https: http:; style-src 'unsafe-inline'; font-src 'self' data: https: http:; frame-ancestors 'self'";

const EMAIL_PREVIEW_PATH = /^\/r\/invites\/[^/]+\/email\/?$/;

/** The policy for one response: the email preview's sandbox on its route, the nonce policy everywhere else. */
export function policyFor(pathname: string, options: PolicyOptions): string {
  return EMAIL_PREVIEW_PATH.test(pathname) ? EMAIL_PREVIEW_CSP : contentSecurityPolicy(options);
}

/** Recording happens in our own page; nothing else (and no frame) gets the camera, microphone or screen. */
export const PERMISSIONS_POLICY = "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), browsing-topics=()";

/** The fixed headers, for next.config.ts; the Content-Security-Policy comes per request from proxy.ts (policyFor). */
export function securityHeaders(): readonly Header[] {
  return [
    { key: "Strict-Transport-Security", value: `max-age=${TWO_YEARS_SECONDS}; includeSubDomains` },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Candidate and setup links carry their token in the path: no page ever sends its URL to another site.
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // Candidate links and admin pages stay out of search engines.
    { key: "X-Robots-Tag", value: "noindex, nofollow" },
  ];
}
