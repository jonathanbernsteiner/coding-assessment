/**
 * Submission files, recording chunks and answer clips in the private bucket. Paths mirror the
 * local folders: submissions/<token>/<name>, recordings/<token>/take-<n>/<track>-<seq>.chunk,
 * media/<token>/<name>. Keys stored on invites and transcripts stay `<token>/<name>`, as locally.
 */
import { readFile } from "node:fs/promises";
import { inviteTokenSchema } from "../../invite/schema.ts";
import { type ChunkParams, chunkParamsSchema } from "../../walkthrough/schema.ts";
import { ARTIFACT_NAMES, type ArtifactName, type ArtifactStore, parseArtifactKey, starterArchiveKey, uploadKey } from "../artifact-store.ts";
import { type MediaStore, parseMediaKey } from "../media-store.ts";
import { chunkFile, chunkOf, compareChunks, type RecordingStore, takeFolder } from "../recording-store.ts";
import type { Bucket } from "./bucket.ts";

const SUBMISSIONS = "submissions";
const RECORDINGS = "recordings";
const MEDIA = "media";
const OCTET_STREAM = "application/octet-stream";
const ZIP = "application/zip";

const ARTIFACT_TYPES: Readonly<Record<ArtifactName, string>> = {
  [ARTIFACT_NAMES.notes]: "text/markdown; charset=utf-8",
  [ARTIFACT_NAMES.gitLog]: "text/plain; charset=utf-8",
  [ARTIFACT_NAMES.tarball]: "application/gzip",
  [ARTIFACT_NAMES.commitLog]: "text/plain; charset=utf-8",
  [ARTIFACT_NAMES.aiSessions]: "application/gzip",
};

/** "starters/<id>/" from "starters/<id>/starter.zip". */
const folderOf = (key: string) => key.replace(/[^/]+$/, "");

function checkedToken(token: string): string {
  const parsed = inviteTokenSchema.safeParse(token);
  if (!parsed.success) throw new Error("Refusing an invite token that is not 64 hex characters");
  return parsed.data;
}

export function createSupabaseArtifactStore(bucket: Bucket): ArtifactStore {
  const pathOf = (key: string) => {
    const { token, name } = parseArtifactKey(key);
    return `${SUBMISSIONS}/${token}/${name}`;
  };

  return {
    async put(token, name, content) {
      const key = `${token}/${name}`;
      await bucket.put(pathOf(key), content, ARTIFACT_TYPES[name]);
      return { key, bytes: content.byteLength };
    },
    // Submission files are written once at submit: one round trip each for the review and record pages.
    get: async (key) => bucket.download(pathOf(key)),
    deleteAll: async (token) => bucket.removeAll(`${SUBMISSIONS}/${checkedToken(token)}/`),
    // Uploaded challenge starters sit beside the submissions, under the key the record stores.
    async putStarter(challengeId, content) {
      const key = starterArchiveKey(challengeId);
      await bucket.put(key, content, ZIP);
      return { key, bytes: content.byteLength };
    },
    getStarter: async (challengeId) => bucket.get(starterArchiveKey(challengeId)),
    deleteStarter: async (challengeId) => bucket.removeAll(folderOf(starterArchiveKey(challengeId))),
    // Direct uploads (a 50 MB zip never passes through a Vercel function): the browser PUTs to the
    // signed URL, the server reads the zip back, checks it and moves it under the challenge's id.
    signUpload: async (uploadId) => ({ url: await bucket.signUpload(uploadKey(uploadId)), headers: { "content-type": ZIP } }),
    getUpload: async (uploadId) => bucket.get(uploadKey(uploadId)),
    async moveUploadToStarter(uploadId, challengeId) {
      const from = uploadKey(uploadId);
      const bytes = await bucket.size(from);
      if (bytes === null) throw new Error(`Upload ${uploadId} has no zip to move`);
      const key = starterArchiveKey(challengeId);
      await bucket.removeAll(folderOf(key));
      await bucket.move(from, key);
      return { key, bytes };
    },
    deleteUpload: async (uploadId) => bucket.removeAll(folderOf(uploadKey(uploadId))),
  };
}

export function createSupabaseRecordingStore(bucket: Bucket): RecordingStore {
  const folderOf = (token: string) => `${RECORDINGS}/${checkedToken(token)}/`;
  const pathOf = (token: string, chunk: ChunkParams) => {
    const { take, track, seq } = chunkParamsSchema.parse(chunk);
    return `${folderOf(token)}${takeFolder(take)}/${chunkFile(track, seq)}`;
  };

  return {
    async putChunk(token, chunk, content) {
      await bucket.put(pathOf(token, chunk), content, OCTET_STREAM);
      return { ...chunk, bytes: content.byteLength };
    },
    async listChunks(token) {
      const folder = folderOf(token);
      const chunks = (await bucket.list(folder)).map((object) => {
        const [take = "", file = "", ...rest] = object.path.slice(folder.length).split("/");
        return rest.length === 0 ? chunkOf(take, file, object.bytes) : null;
      });
      return chunks.filter((chunk) => chunk !== null).sort(compareChunks);
    },
    getChunk: async (token, chunk) => bucket.get(pathOf(token, chunk)),
    deleteRecording: async (token) => bucket.removeAll(folderOf(token)),
  };
}

export function createSupabaseMediaStore(bucket: Bucket): MediaStore {
  const pathOf = (key: string) => {
    const { token, name } = parseMediaKey(key);
    return `${MEDIA}/${token}/${name}`;
  };
  const typeOf = (name: string) => (name.endsWith(".mp3") ? "audio/mpeg" : "video/mp4");

  return {
    async putFile(token, name, sourcePath) {
      const key = `${token}/${name}`;
      const content = await readFile(sourcePath);
      await bucket.put(pathOf(key), content, typeOf(name));
      return { key, bytes: content.byteLength };
    },
    size: async (key) => bucket.size(pathOf(key)),
    read: async (key) => bucket.get(pathOf(key)),
    stream: async (key, range) => bucket.readRange(pathOf(key), range),
    deleteAll: async (token) => bucket.removeAll(`${MEDIA}/${checkedToken(token)}/`),
    playbackUrl: async (key, expiresInSeconds) => bucket.signedUrl(pathOf(key), expiresInSeconds),
  };
}
