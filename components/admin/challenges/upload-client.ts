/**
 * The browser side of a challenge upload (components/admin/challenges/new-challenge-form.tsx): the
 * two ways in, the phases the form shows, and the PUT with progress. No React here.
 */
import { z } from "zod";
import { beginUploadAction, finishUploadAction } from "../../../app/r/assessments/new/actions.ts";
import { CHALLENGE_TEXT } from "./texts.ts";

/** "server": the zip goes to /r/assessments/upload as multipart (local files). "direct": the browser PUTs it into storage. */
export type UploadMode = "server" | "direct";

export type UploadPhase = { readonly kind: "uploading"; readonly percent: number } | { readonly kind: "checking" } | { readonly kind: "creating" };
export type UploadOutcome = { readonly ok: true; readonly href: string } | { readonly ok: false; readonly message: string };

const TEXT = CHALLENGE_TEXT.newPage;
export const UPLOAD_PATH = "/r/assessments/upload";
const PERCENT = 100;
const HTTP_TOO_LARGE = 413;

const responseSchema = z.union([z.object({ ok: z.literal(true), href: z.string() }), z.object({ ok: z.literal(false), message: z.string() })]);

/** One line under the send button while the upload runs. */
export function phaseLabel(phase: UploadPhase): string {
  if (phase.kind === "uploading") return TEXT.uploadingPercent(phase.percent);
  return phase.kind === "checking" ? TEXT.checking : TEXT.creating;
}

export const percentOf = (loaded: number, total: number): number => (total <= 0 ? 0 : Math.min(PERCENT, Math.floor((loaded / total) * PERCENT)));

/** The sentence for a PUT that came back with an error status. */
export function putFailureMessage(status: number): string {
  return status === HTTP_TOO_LARGE ? TEXT.tooBigForStorage : TEXT.putFailed(status);
}

/** PUTs the file with XMLHttpRequest, the one browser API that reports upload progress. Resolves on 2xx. */
export function putWithProgress(url: string, headers: Readonly<Record<string, string>>, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
    request.upload.onprogress = (event) => onProgress(percentOf(event.loaded, event.lengthComputable ? event.total : file.size));
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(new Error(putFailureMessage(request.status))));
    request.onerror = () => reject(new Error(TEXT.networkFailed));
    request.onabort = () => reject(new Error(TEXT.networkFailed));
    request.send(file);
  });
}

/** The multipart route: the whole zip in one request, no progress beyond "Uploading…". */
export async function uploadThroughServer(file: File, roleTitle: string, title: string, onPhase: (phase: UploadPhase) => void): Promise<UploadOutcome> {
  onPhase({ kind: "uploading", percent: 0 });
  const body = new FormData();
  body.set("file", file);
  body.set("role", roleTitle);
  body.set("title", title);
  try {
    const response = await fetch(UPLOAD_PATH, { method: "POST", body });
    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return { ok: false, message: response.status === HTTP_TOO_LARGE ? TEXT.tooBigForServer : TEXT.putFailed(response.status) };
    return parsed.data;
  } catch {
    return { ok: false, message: TEXT.networkFailed };
  }
}

/** Direct: begin (sign), PUT with progress, finish (check and register). Every failure comes back as one sentence. */
export async function uploadDirect(file: File, roleTitle: string, title: string, onPhase: (phase: UploadPhase) => void): Promise<UploadOutcome> {
  const fields = { fileName: file.name, roleTitle, title };
  const begun = await beginUploadAction({ ...fields, bytes: file.size });
  if (!begun.ok) return begun;
  onPhase({ kind: "uploading", percent: 0 });
  try {
    await putWithProgress(begun.url, begun.headers, file, (percent) => onPhase({ kind: "uploading", percent }));
  } catch (error: unknown) {
    return { ok: false, message: error instanceof Error ? error.message : TEXT.networkFailed };
  }
  onPhase({ kind: "checking" });
  return finishUploadAction(begun.uploadId, fields);
}

export function uploadChallenge(mode: UploadMode, file: File, roleTitle: string, title: string, onPhase: (phase: UploadPhase) => void): Promise<UploadOutcome> {
  return mode === "direct" ? uploadDirect(file, roleTitle, title, onPhase) : uploadThroughServer(file, roleTitle, title, onPhase);
}
