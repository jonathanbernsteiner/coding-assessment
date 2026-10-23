import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { ByteRange } from "../media-store.ts";
import { DEFAULT_BUCKET, isMissingObject, supabaseError, type SupabaseOptions } from "./client.ts";

const LIST_PAGE_SIZE = 1_000;
/** Storage removes at most this many objects per request. */
const REMOVE_BATCH_SIZE = 1_000;
const HTTP_PARTIAL = 206;
const HTTP_OK = 200;
/** The server reads a range right away, so its URL only needs to live for that one request. */
const RANGE_URL_SECONDS = 60;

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
  size(path: string): Promise<number | null>;
  /** Every object under `prefix`, at any depth, across all pages. */
  list(prefix: string): Promise<readonly StoredObject[]>;
  /** Removes every object under `prefix`. Safe when there is none. */
  removeAll(prefix: string): Promise<void>;
  signedUrl(path: string, expiresInSeconds: number): Promise<string | null>;
  readRange(path: string, range: ByteRange): Promise<ReadableStream<Uint8Array> | null>;
}

const listedObjectSchema = z.object({ name: z.string(), metadata: z.object({ size: z.number() }).nullable() });

function batches<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

export function createBucket(client: SupabaseClient, options: SupabaseOptions): Bucket {
  const name = options.bucket ?? DEFAULT_BUCKET;
  const files = () => client.storage.from(name);

  async function listPage(prefix: string, cursor: string | undefined): Promise<readonly StoredObject[]> {
    const { data, error } = await files().listV2({ prefix, limit: LIST_PAGE_SIZE, cursor });
    if (error !== null) throw supabaseError(`List ${prefix} in bucket ${name}`, error);
    const objects = data.objects.map((object) => listedObjectSchema.parse(object));
    const page = objects.map((object) => ({ path: object.name, bytes: object.metadata?.size ?? 0 }));
    if (!data.hasNext || data.nextCursor === undefined) return page;
    return [...page, ...(await listPage(prefix, data.nextCursor))];
  }

  async function signedUrl(path: string, expiresInSeconds: number): Promise<string | null> {
    const { data, error } = await files().createSignedUrl(path, expiresInSeconds);
    if (error !== null && isMissingObject(error)) return null;
    if (error !== null) throw supabaseError(`Sign ${path}`, error);
    return data.signedUrl;
  }

  return {
    async put(path, content, contentType) {
      const { error } = await files().upload(path, content, { contentType, upsert: true });
      if (error !== null) throw supabaseError(`Upload ${path} to bucket ${name}`, error);
    },

    async get(path) {
      const { data, error } = await files().download(path);
      if (error !== null && isMissingObject(error)) return null;
      if (error !== null) throw supabaseError(`Download ${path}`, error);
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

    async readRange(path, range) {
      const url = await signedUrl(path, RANGE_URL_SECONDS);
      if (url === null) return null;
      const response = await fetch(url, { headers: { Range: `bytes=${range.start}-${range.end}` } });
      if (response.status !== HTTP_PARTIAL && response.status !== HTTP_OK) {
        throw new Error(`Read bytes ${range.start}-${range.end} of ${path}: HTTP ${response.status}`);
      }
      return response.body;
    },
  };
}
