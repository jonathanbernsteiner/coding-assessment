"use client";

import { useState } from "react";
import { answerWords } from "../../lib/review/answer-words.ts";
import type { PlaylistClip } from "../../lib/review/playlist.ts";
import { NO_VIDEO_NOTE } from "./answer-text.ts";
import { VIDEO_TEXT as TEXT } from "./texts.ts";

/** A long answer: its start with "…" and "Show all", or the whole of it with "Show less". */
function SpokenWords({ text }: { readonly text: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const words = answerWords(text);
  if (!words.isShortened) return <>{words.full}</>;
  return (
    <>
      {isOpen ? words.full : `${words.preview}${TEXT.shortened}`}{" "}
      <button type="button" className="video-card-more" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? TEXT.showLess : TEXT.showAll}
      </button>
    </>
  );
}

/**
 * The "A:" of the question card: the candidate's transcribed words verbatim, or the line that says
 * why there are none. Never a summary or any other text a model wrote about the answer.
 */
export function AnswerLine({ clip }: { readonly clip: Pick<PlaylistClip, "hasVideo" | "note" | "answer"> }) {
  const content = !clip.hasVideo ? NO_VIDEO_NOTE : (clip.note ?? (clip.answer === "" ? TEXT.noAnswer : <SpokenWords text={clip.answer} />));
  return <p className="video-card-answer">{content}</p>;
}
