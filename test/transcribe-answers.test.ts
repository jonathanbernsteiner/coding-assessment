import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createLocalMediaStore } from "../lib/storage/local-media-store.ts";
import type { Transcriber } from "../lib/transcription/transcriber.ts";
import { transcribeAnswers } from "../lib/transcription/transcribe-answers.ts";
import { AUDIO, pendingAnswer } from "./transcription-helpers.ts";

const TOKEN = "d".repeat(64);

/** Hears `texts[n - 1]` in the audio of question n, as one segment. */
function transcriberHearing(texts: readonly string[]): Transcriber {
  return {
    modelId: "fake-transcriber",
    async transcribe(_audio, fileName, durationSeconds) {
      const text = texts[Number(/^q(\d+)/.exec(fileName)?.[1]) - 1] ?? "";
      return { text, segments: text === "" ? [] : [{ startSeconds: 0, endSeconds: durationSeconds, text }] };
    },
  };
}

describe("transcribing the answers", () => {
  let dataDir = "";
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("marks an answer that comes back empty or as Whisper's silence phrase only as silent", async () => {
    dataDir = await mkdtemp(join(tmpdir(), "transcribe-answers-"));
    const media = createLocalMediaStore(dataDir);
    const source = join(dataDir, "audio.mp3");
    await writeFile(source, AUDIO);
    const answers = await Promise.all([1, 2, 3].map(async (question) => pendingAnswer(question, (await media.putFile(TOKEN, `q${question}-audio.mp3`, source)).key)));

    const heard = ["We need audit logs. Thank you for watching!", "Thank you for watching!", ""];
    const [spoken, noise, nothing] = await transcribeAnswers(transcriberHearing(heard), media, answers);

    expect(spoken).toMatchObject({ status: "transcribed", text: "We need audit logs. Thank you for watching!" });
    expect(noise).toMatchObject({ status: "silent", text: "", segments: [] });
    expect(nothing).toMatchObject({ status: "silent", text: "", segments: [] });
    expect(noise?.clips.audio).not.toBeNull();
  });
});
