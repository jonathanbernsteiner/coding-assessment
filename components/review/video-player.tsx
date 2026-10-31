"use client";

import { useEffect, useRef, useState } from "react";
import { activeLineKey, type ClipPosition, locate, nextPlayable, overallSeconds, type Playlist, playableIndexes, transcriptLines } from "../../lib/review/playlist.ts";
import { formatTimestamp } from "../../lib/transcription/timestamps.ts";
import { useSyncedCamera } from "./use-synced-camera.ts";
import { AnswerLine } from "./answer-line.tsx";
import { VIDEO_TEXT as TEXT } from "./texts.ts";

const SPEEDS = [1, 1.25, 1.5, 2] as const;

interface ResponsesProps {
  readonly playlist: Playlist;
  readonly current: number | null;
  readonly onPick: (clipIndex: number) => void;
}

/** 1..N: filled for an answer with video, outlined without; the one playing has a dark outline. */
function Responses({ playlist, current, onPick }: ResponsesProps) {
  return (
    <div className="video-responses">
      <span className="video-label">{TEXT.responses}</span>
      <div className="video-response-row" role="group" aria-label={TEXT.responses}>
        {playlist.clips.map((clip, index) => (
          <button
            key={clip.question}
            type="button"
            className={clip.hasVideo ? "video-response" : "video-response video-response--empty"}
            aria-pressed={index === current}
            aria-label={clip.hasVideo ? `Question ${clip.question}` : `Question ${clip.question}, no video`}
            title={clip.hasVideo ? undefined : `Question ${clip.question}: no video`}
            onClick={() => onPick(index)}
          >
            {clip.question}
          </button>
        ))}
      </div>
    </div>
  );
}

function QuestionCard({ playlist, current }: { readonly playlist: Playlist; readonly current: number | null }) {
  const clip = current === null ? undefined : playlist.clips[current];
  if (clip === undefined) return null;
  return (
    <section className="video-card" aria-label={`Question ${clip.question}`}>
      <div className="video-card-row">
        <span className="video-card-mark">{TEXT.question}</span>
        <p className="video-card-question">{clip.questionText}</p>
        {clip.hasVideo ? <span className="video-card-at">{formatTimestamp(clip.startSeconds)}</span> : null}
      </div>
      <div className="video-card-row">
        <span className="video-card-mark">{TEXT.answer}</span>
        <AnswerLine key={clip.question} clip={clip} />
      </div>
    </section>
  );
}

interface TranscriptProps {
  readonly playlist: Playlist;
  readonly activeKey: string | null;
  readonly onSeek: (seconds: number) => void;
}

/** Keeps the spoken line in view by scrolling the list itself, never the page (scrollIntoView would jump a phone past the summary on load). */
function followLine(list: HTMLOListElement, line: HTMLLIElement): void {
  const top = line.offsetTop - list.offsetTop;
  const bottom = top + line.offsetHeight;
  if (top < list.scrollTop) list.scrollTo({ top });
  else if (bottom > list.scrollTop + list.clientHeight) list.scrollTo({ top: bottom - list.clientHeight });
}

function Transcript({ playlist, activeKey, onSeek }: TranscriptProps) {
  const lines = transcriptLines(playlist);
  const list = useRef<HTMLOListElement>(null);
  const active = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (list.current !== null && active.current !== null) followLine(list.current, active.current);
  }, [activeKey]);
  return (
    <section className="video-transcript" aria-label={TEXT.transcript}>
      <span className="video-label">{TEXT.transcript}</span>
      <ol className="video-lines" ref={list}>
        {lines.map((line) =>
          line.isHeading ? (
            <li key={line.key} className="video-line video-line--heading">
              <span className="video-line-at" />
              <span>{line.text}</span>
            </li>
          ) : (
            <li key={line.key} ref={line.key === activeKey ? active : null} className={line.key === activeKey ? "video-line is-active" : "video-line"}>
              <button type="button" className="video-line-button" onClick={() => onSeek(line.atSeconds ?? 0)}>
                <span className="video-line-at">{formatTimestamp(line.atSeconds ?? 0)}</span>
                <span className="video-line-text">{line.text}</span>
              </button>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}

function SpeedButtons({ speed, onChange }: { readonly speed: number; readonly onChange: (speed: number) => void }) {
  return (
    <div className="video-speed" role="group" aria-label={TEXT.speed}>
      {SPEEDS.map((option) => (
        <button key={option} type="button" className="video-speed-button" aria-pressed={speed === option} onClick={() => onChange(option)}>
          {option}×
        </button>
      ))}
    </div>
  );
}

/** The whole walkthrough as one player over the clips, the responses and the question under it, the transcript beside it. */
export function WalkthroughPlayer({ playlist }: { readonly playlist: Playlist }) {
  const screen = useRef<HTMLVideoElement>(null);
  const camera = useRef<HTMLVideoElement>(null);
  const [position, setPosition] = useState<ClipPosition | null>(() => locate(playlist, 0));
  const [speed, setSpeed] = useState<number>(1);
  const [showCamera, setShowCamera] = useState(true);
  /** Set when a seek lands on a clip not loaded yet: applied once that clip can play. */
  const pendingOffset = useRef<number | null>(null);

  const clip = position === null ? null : (playlist.clips[position.clipIndex] ?? null);
  useSyncedCamera({ screen, camera, screenSrc: clip?.screenSrc ?? null, cameraSrc: clip?.cameraSrc ?? null });
  const seconds = position === null ? 0 : overallSeconds(playlist, position.clipIndex, position.offsetSeconds);
  const activeKey = activeLineKey(transcriptLines(playlist), position, seconds);

  function seekTo(target: ClipPosition): void {
    const player = screen.current;
    if (player === null) return;
    const sameClip = position?.clipIndex === target.clipIndex;
    setPosition(target);
    if (sameClip) {
      player.currentTime = target.offsetSeconds;
      void player.play().catch(() => undefined);
      return;
    }
    // The src changes with the clip; the offset is applied when the new clip is ready.
    pendingOffset.current = target.offsetSeconds;
  }

  const seekSeconds = (at: number) => {
    const target = locate(playlist, at);
    if (target !== null) seekTo(target);
  };

  const onLoaded = () => {
    const player = screen.current;
    if (player === null) return;
    const offset = pendingOffset.current;
    pendingOffset.current = null;
    if (offset !== null) {
      player.currentTime = offset;
      void player.play().catch(() => undefined);
    }
    player.playbackRate = speed;
  };

  const onEnded = () => {
    if (position === null) return;
    const next = nextPlayable(playlist, position.clipIndex);
    if (next !== null) seekTo({ clipIndex: next, offsetSeconds: 0 });
  };

  const changeSpeed = (next: number) => {
    setSpeed(next);
    if (screen.current !== null) screen.current.playbackRate = next;
  };

  if (playableIndexes(playlist).length === 0) {
    return (
      <div className="video-walkthrough">
        <div className="video-main">
          <p className="video-note">{TEXT.noVideoAtAll}</p>
          <Responses playlist={playlist} current={null} onPick={() => undefined} />
        </div>
        <Transcript playlist={playlist} activeKey={null} onSeek={() => undefined} />
      </div>
    );
  }

  return (
    <div className="video-walkthrough">
      <div className="video-main">
        <div className="video-stage">
          <video
            ref={screen}
            key={clip?.screenSrc ?? "none"}
            className="video-screen"
            src={clip?.screenSrc ?? undefined}
            controls
            playsInline
            preload="metadata"
            aria-label={TEXT.player}
            onLoadedMetadata={onLoaded}
            onTimeUpdate={(event) => {
              if (position !== null) setPosition({ clipIndex: position.clipIndex, offsetSeconds: event.currentTarget.currentTime });
            }}
            onEnded={onEnded}
          />
          {clip?.cameraSrc === null || clip?.cameraSrc === undefined ? null : (
            <div className={showCamera ? "video-camera" : "video-camera is-hidden"}>
              <video ref={camera} key={clip.cameraSrc} className="video-camera-clip" src={clip.cameraSrc} muted playsInline preload="auto" aria-label={TEXT.camera} />
              <button type="button" className="video-camera-toggle" onClick={() => setShowCamera(!showCamera)}>
                {showCamera ? TEXT.hideCamera : TEXT.showCamera}
              </button>
            </div>
          )}
          <span className="video-clock" aria-live="off" title={TEXT.wholeWalkthrough}>
            {formatTimestamp(seconds)} / {formatTimestamp(playlist.totalSeconds)}
          </span>
        </div>
        <div className="video-under">
          <Responses playlist={playlist} current={position?.clipIndex ?? null} onPick={(index) => seekTo({ clipIndex: index, offsetSeconds: 0 })} />
          <SpeedButtons speed={speed} onChange={changeSpeed} />
        </div>
        <QuestionCard playlist={playlist} current={position?.clipIndex ?? null} />
      </div>
      <Transcript playlist={playlist} activeKey={activeKey} onSeek={seekSeconds} />
    </div>
  );
}
