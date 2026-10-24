import { describe, expect, it } from "vitest";
import { isSilenceHallucination } from "../lib/transcription/hallucinations.ts";

describe("Whisper's silence phrases", () => {
  it("knows its sign-offs whatever the punctuation and case", () => {
    for (const text of ["Thank you for watching!", "Thank you for watching.", "thanks for watching", " THANK YOU. ", "Please like and subscribe!", "You", "[Music]", "♪ ♪", "Don't forget to like and subscribe."]) {
      expect(isSilenceHallucination(text), text).toBe(true);
    }
  });

  it("knows subtitle credits, also in the other languages Whisper drifts into", () => {
    for (const text of ["Subtitles by the Amara.org community", "Untertitel im Auftrag des ZDF für funk, 2017", "Sous-titres réalisés par la communauté d'Amara.org", "Продолжение следует...", "ご視聴ありがとうございました"]) {
      expect(isSilenceHallucination(text), text).toBe(true);
    }
  });

  it("takes an answer made of several of them as silence too", () => {
    expect(isSilenceHallucination("Thank you for watching! Please subscribe. Bye.")).toBe(true);
  });

  it("keeps every answer with something else in it, even one that ends with a sign-off", () => {
    for (const text of ["I would start with the retry helper. Thank you for watching!", "Thank you for asking, the indexes come first.", "Thank you for watching the logs with me", "No."]) {
      expect(isSilenceHallucination(text), text).toBe(false);
    }
  });
});
