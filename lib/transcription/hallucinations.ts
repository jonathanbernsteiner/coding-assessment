/**
 * What Whisper writes for silence or noise when it makes words up: sign-offs and subtitle credits
 * from the videos it learned from ("Thank you for watching!"). An answer made of nothing else
 * says nothing. Only whole answers are judged; a real answer that ends this way keeps its words.
 */

const SILENCE_PHRASES = [
  "Thank you for watching",
  "Thanks for watching",
  "Thank you so much for watching",
  "Thank you very much for watching",
  "Thank you for listening",
  "Thank you",
  "Thank you very much",
  "Thanks",
  "Please subscribe",
  "Please like and subscribe",
  "Like and subscribe",
  "Don't forget to like and subscribe",
  "Subscribe to my channel",
  "See you next time",
  "See you in the next video",
  "Bye",
  "Bye bye",
  "You",
  "The end",
  "Music",
  "Applause",
  "Silence",
  "Blank audio",
  "Vielen Dank fürs Zuschauen",
  "Danke fürs Zuschauen",
  "Bis zum nächsten Mal",
  "Merci d'avoir regardé",
  "Gracias por ver",
  "Продолжение следует",
  "ご視聴ありがとうございました",
] as const;

/** Subtitle and caption credits, in the languages Whisper drifts into on noise. */
const CREDIT_PATTERNS: readonly RegExp[] = [
  /(?:^| )amara org(?: |$)/u,
  /^(?:subtitles?|subtitled|captions?|captioned|captioning|transcribed|transcription|translated|translation) by(?: |$)/u,
  /^(?:untertitel|untertitelung|sous titres?|sottotitoli|subtítulos|legendas|субтитры)(?: |$)/u,
];

/** Sentence ends: punctuation before a space or the end ("Amara.org" stays whole), CJK marks, new lines. */
const SENTENCE_BREAK = /[.!?…]+(?=\s|$)|[。！？\n]+/u;

/** Lower case letters and digits between single spaces: punctuation and apostrophes never decide. */
function normalized(text: string): string {
  return text.normalize("NFKC").toLowerCase().replace(/['’]/gu, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

const KNOWN_PHRASES: ReadonlySet<string> = new Set(SILENCE_PHRASES.map(normalized));

const isSilencePhrase = (sentence: string) => KNOWN_PHRASES.has(sentence) || CREDIT_PATTERNS.some((pattern) => pattern.test(sentence));

/** True when every sentence of `text` is a known silence phrase or credit (or there are no words at all). */
export function isSilenceHallucination(text: string): boolean {
  return text.split(SENTENCE_BREAK).map(normalized).filter((sentence) => sentence !== "").every(isSilencePhrase);
}
