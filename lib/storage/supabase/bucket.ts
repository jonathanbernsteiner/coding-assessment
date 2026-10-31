import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ByteRange } from "../media-store.ts";
import { isMissingObject, supabaseError, type SupabaseOptions } from "./client.ts";
import { storageFetch } from "./debug-fetch.ts";

const LIST_PAGE_SIZE = 1_000;
/** Storage removes at most this many objects per request. */
const REMOVE_BATCH_SIZE = 1_000;
/**
 * Storage serves objects through a CDN that caches for an hour by default; a replaced clip or a
 * deleted recording could then still be served. max-age=0 makes every read revalidate (the CDN
 * still needs about a minute to drop a deleted object from URLs it already served).
 */
const NO_CACHE = "0";
/** The server reads right after signing, so its own URLs only need to live for that request. */
const READ_URL_SECONDS = 60;
const HTTP_PARTIAL = 206;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

export interface StoredObject {
  /** Full path inside the bucket. */
  readonly path: string;
  readonly bytes: number;
}

/** The few bucket operations the stores need, with missing objects as null instead of errors. */
export interface Bucket {
  /** Writes the object, replacing what is stored under the path. */
  put(path: string, content: Buffer, contentType: string): Promise<void>;
  get(path: string): Promise<Buffer | null>;
  /**
   * The object in one round trip through the Storage API (get() signs a URL first, two round trips).
   * For objects written once under their path: Storage caches an object for as long as its own
   * Cache-Control says, and put() stores every object with max-age=0.
   */
  download(path: string): Promise<Buffer | null>;
  size(path: string): Promise<number | null>;
  /** Every object under `prefix`, at any depth, across all pages. */
  list(prefix: string): Promise<readonly StoredObject[]>;
  /** Removes every object under `prefix`. Safe when there is none. */
  removeAll(prefix: string): Promise<void>;
  signedUrl(path: string, expiresInSeconds: number): Promise<string | null>;
  readRange(path: string, range: ByteRange): Promise<ReadableStream<Uint8Array> | null>;
  /** A URL a browser can PUT one object to, token included, without any key (valid for two hours). */
  signUpload(path: string): Promise<string>;
  /** Renames an object; throws when it is missing. */
  move(from: string, to: string): Promise<void>;
}

const listedObjectSchema = z.object({ name: z.string(), metadata: z.object({ size: z.number() }).nullable() });
const errorBodySchema = z.object({ statusCode: z.string().optional(), error: z.string().optional() });

function batches<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

/** Storage answers an object deleted after signing with 400 and a "404" in the body. */
async function isGoneResponse(response: Response): Promise<boolean> {
  if (response.status === HTTP_NOT_FOUND) return true;
  if (response.status !== HTTP_BAD_REQUEST) return false;
  const body = errorBodySchema.safeParse(await response.json().catch(() => null));
  return body.success && (body.data.statusCode === String(HTTP_NOT_FOUND) || body.data.error === "not_found");
}

export function createBucket(client: SupabaseClient, options: SupabaseOptions): Bucket {
  const name = options.bucket;
  if (name === undefined) throw new Error("No storage bucket given: set SUPABASE_BUCKET");
  const files = () => client.storage.from(name);

  async function listPage(prefix: string, cursor: string | undefined): Promise<readonly StoredObject[]> {
    const { data, error } = await files().listV2({ prefix, limit: LIST_PAGE_SIZE, cursor });
    if (error !== null) throw supabaseError(`List ${prefix} in bucket ${name}`, error);
    const page = data.objects.map((object) => listedObjectSchema.parse(object)).map((object) => ({ path: object.name, bytes: object.metadata?.size ?? 0 }));
    if (!data.hasNext || data.nextCursor === undefined) return page;
    return [...page, ...(await listPage(prefix, data.nextCursor))];
  }

  async function signedUrl(path: string, expiresInSeconds: number): Promise<string | null> {
    const { data, error } = await files().createSignedUrl(path, expiresInSeconds);
    if (error !== null && isMissingObject(error)) return null;
    if (error !== null) throw supabaseError(`Sign ${path}`, error);
    return data.signedUrl;
  }

  /** Reads through a fresh signed URL: unlike download(), it always revalidates with Storage. */
  async function fetchObject(path: string, headers: Readonly<Record<string, string>>): Promise<Response | null> {
    const url = await signedUrl(path, READ_URL_SECONDS);
    if (url === null) return null;
    const response = await storageFetch(url, { headers: { ...headers }, cache: "no-store" });
    if (response.ok) return response;
    if (await isGoneResponse(response)) return null;
    throw new Error(`Read ${path} from bucket ${name}: HTTP ${response.status}`);
  }

  return {
    async put(path, content, contentType) {
      const { error } = await files().upload(path, content, { contentType, upsert: true, cacheControl: NO_CACHE });
      if (error !== null) throw supabaseError(`Upload ${path} to bucket ${name}`, error);
    },

    async get(path) {
      const response = await fetchObject(path, {});
      return response === null ? null : Buffer.from(await response.arrayBuffer());
    },

    async download(path) {
      const { data, error } = await files().download(path);
      if (error !== null && isMissingObject(error)) return null;
      if (error !== null) throw supabaseError(`Download ${path} from bucket ${name}`, error);
      return Buffer.from(await data.arrayBuffer());
    },

    async size(path) {
      const { data, error } = await files().info(path);
      if (error !== null && isMissingObject(error)) return null;
      if (error !== null) throw supabaseError(`Read the size of ${path}`, error);
      return data.size ?? null;
    },

    list: (prefix) => listPage(prefix, undefined),

    async removeAll(prefix) {
      const paths = (await listPage(prefix, undefined)).map((object) => object.path);
      for (const batch of batches(paths, REMOVE_BATCH_SIZE)) {
        const { error } = await files().remove([...batch]);
        if (error !== null) throw supabaseError(`Remove ${batch.length} objects under ${prefix}`, error);
      }
    },

    signedUrl,

    async signUpload(path) {
      const { data, error } = await files().createSignedUploadUrl(path, { upsert: true });
      if (error !== null) throw supabaseError(`Sign an upload to ${path}`, error);
      return data.signedUrl;
    },

    async move(from, to) {
      const { error } = await files().move(from, to);
      if (error !== null) throw supabaseError(`Move ${from} to ${to}`, error);
    },

    async readRange(path, range) {
      const response = await fetchObject(path, { Range: `bytes=${range.start}-${range.end}` });
      if (response !== null && response.status !== HTTP_PARTIAL) throw new Error(`Read bytes of ${path}: no partial content (HTTP ${response.status})`);
      return response?.body ?? null;
    },
  };
}
