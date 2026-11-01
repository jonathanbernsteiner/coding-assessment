"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { donePath } from "../../lib/assessment.ts";
import type { SubmittedFile } from "../../lib/submission/files.ts";
import type { SessionController, SessionStage } from "../../lib/walkthrough/client/session-controller.ts";
import type { WalkthroughProgress } from "../../lib/walkthrough/schema.ts";
import type { WalkthroughTiming } from "../../lib/walkthrough/timing.ts";
import { CodeArea } from "./code-area.tsx";
import { FinishingView } from "./finishing-view.tsx";
import { CameraPreview, MicPanel } from "./device-panels.tsx";
import { MicCheckAlert } from "./mic-check-alert.tsx";
import { RecordLayout } from "./record-layout.tsx";
import { RecordPanel } from "./record-panel.tsx";
import { RecordingClock } from "./recording-clock.tsx";
import { type ShareMode, ShareScreenModal } from "./share-screen-modal.tsx";
import { useAudioLevel } from "./use-audio-level.ts";
import { type CameraAndMic, useCameraAndMic } from "./use-camera-and-mic.ts";
import { useCountdown } from "./use-countdown.ts";
import { useExploreStart } from "./use-explore-start.ts";
import { type MicCheck, useMicCheck } from "./use-mic-check.ts";
import { useScreenShare } from "./use-screen-share.ts";
import { useWalkthroughSession } from "./use-walkthrough-session.ts";

interface RecordRoomProps {
  /** The done page's view (title, thanks, buttons), shown the moment Finish recording is clicked. */
  readonly finishedView: ReactNode;
  readonly token: string;
  /** The assessment's title, at the left of the top bar. */
  readonly title: string;
  readonly files: readonly SubmittedFile[] | null;
  readonly initialProgress: WalkthroughProgress;
  /**
   * Explore time left as the page opens: all of it on the first visit; after leaving and coming back
   * what the clock has left since that first visit (0 once it is used).
   */
  readonly exploreLeftMs: number;
  /** True once an earlier visit started the explore clock on the server. */
  readonly isExploreStarted: boolean;
  readonly timing: WalkthroughTiming;
  /** The challenge's questions, in order; one answer time each in `timing`. */
  readonly questions: readonly string[];
  /** The challenge's README, opened first. */
  readonly readme: string;
}

const WAITING_FOR_SCREEN: ReadonlySet<SessionStage> = new Set(["idle", "interrupted"]);
const ENDED: ReadonlySet<SessionStage> = new Set(["finishing", "failed"]);
const RECORDING: ReadonlySet<SessionStage> = new Set(["starting", "recording"]);

function shareMode(stage: SessionStage, isResume: boolean): ShareMode {
  if (stage === "interrupted") return "interrupted";
  return isResume ? "resume" : "start";
}

interface RecordMicProps {
  readonly media: CameraAndMic;
  readonly micCheck: MicCheck;
}

/**
 * The top bar's microphone control with its level meter (read from the microphone router's analyser,
 * so it follows a switch) and the microphone check's alert dropping down under it.
 */
function RecordMic({ media, micCheck }: RecordMicProps) {
  const audio = useAudioLevel(media.analyser);
  return (
    <MicPanel
      microphones={media.microphones}
      micId={media.micId}
      onPick={media.pickMic}
      level={audio.level}
      isSilent={audio.isSilent}
      problem={media.micProblem}
    >
      <MicCheckAlert message={micCheck.message} canConfirm={micCheck.canConfirm} confirm={micCheck.confirm} retry={micCheck.retry} />
    </MicPanel>
  );
}

interface RecordingStartOptions {
  readonly controller: SessionController;
  readonly stage: SessionStage;
  readonly isAllAnswered: boolean;
  readonly wantsRecording: boolean;
  readonly screen: MediaStream | null;
  readonly camera: MediaStream | null;
  /** The microphone is live and was heard or confirmed (use-mic-check.ts): never a take without sound. */
  readonly isMicReady: boolean;
  /** Question 1's read time already spent while the screen was not shared (ms), read when the take starts. */
  readonly readUsedMs: () => number;
}

/** Starts (or restarts) recording once it is wanted, screen and camera are there and the microphone passed its check. */
function useRecordingStart({ controller, stage, isAllAnswered, wantsRecording, screen, camera, isMicReady, readUsedMs }: RecordingStartOptions): void {
  useEffect(() => {
    if (isAllAnswered) void controller.finishWithoutRecording();
  }, [isAllAnswered, controller]);

  useEffect(() => {
    if (isAllAnswered || !wantsRecording || !WAITING_FOR_SCREEN.has(stage)) return;
    if (screen === null || camera === null || !isMicReady) return;
    // Only the first take of a fresh walkthrough: after an interruption the next question reads in full.
    void controller.start({ screen, camera }, { readUsedMs: stage === "idle" ? readUsedMs() : 0 });
  }, [isAllAnswered, wantsRecording, stage, screen, camera, isMicReady, controller, readUsedMs]);
}

/**
 * Question 1's reading time runs while the share modal waits once the explore time is over, so a
 * late share lands in question 1's answer phase. Marks when the explore
 * time ran out with the screen not shared yet; returns how long ago that was (0 when it did not).
 */
function useReadingWhileWaiting(isWaiting: boolean): () => number {
  const endedAt = useRef<number | null>(null);
  useEffect(() => {
    if (isWaiting && endedAt.current === null) endedAt.current = performance.now();
  }, [isWaiting]);
  return useCallback(() => (endedAt.current === null ? 0 : performance.now() - endedAt.current), []);
}

/**
 * The record page (RecordLayout): the top bar with the title, the microphone and the recording clock;
 * the submitted code filling the left (the browser IDE with a terminal); the panel on the right (get
 * ready, then the questions) with the camera thumbnail; and the screen share modal on top. The modal
 * always asks for a new share of the entire screen: nothing from the permissions check is reused, and
 * the explore clock runs meanwhile. The explore clock starts on the first visit only; a later visit
 * continues it or skips it once used.
 */
export function RecordRoom({ finishedView, token, title, files, initialProgress, exploreLeftMs: initialExploreLeftMs, isExploreStarted, timing, questions, readme }: RecordRoomProps) {
  const router = useRouter();
  const isResume = initialProgress.status === "recording";
  const isAllAnswered = isResume && initialProgress.nextIndex >= questions.length;
  // A done view link clicked while the last upload ran is followed once the walkthrough is in.
  const heldHref = useRef<string | null>(null);
  const session = useWalkthroughSession(token, timing, useCallback(() => router.replace(heldHref.current ?? donePath(token)), [router, token]));
  const { controller, stage } = session;
  // Camera and microphone go off once the last answer is in (the recorders stopped) or the page failed.
  const media = useCameraAndMic(!ENDED.has(stage));
  const screen = useScreenShare(useCallback(() => controller.interrupt(), [controller]));
  const exploreLeftMs = useCountdown(initialExploreLeftMs, !isResume);
  useExploreStart(token, !isResume && !isExploreStarted);
  const [isStartRequested, setStartRequested] = useState(isResume);
  const wantsRecording = isStartRequested || exploreLeftMs === 0 || stage === "interrupted";
  const readUsedMs = useReadingWhileWaiting(!isResume && !isStartRequested && exploreLeftMs === 0 && screen.stream === null && stage === "idle");

  const isDevicesWanted = !isAllAnswered && wantsRecording && WAITING_FOR_SCREEN.has(stage);
  const micCheck = useMicCheck(media, {
    isRecording: RECORDING.has(stage),
    isStartWanted: isDevicesWanted && screen.stream !== null && media.stream !== null,
    isAnswering: session.run?.stage === "answering",
  });

  useRecordingStart({ controller, stage, isAllAnswered, wantsRecording, screen: screen.stream, camera: media.stream, isMicReady: micCheck.isReady, readUsedMs });

  const needsScreen = !isAllAnswered && screen.stream === null && WAITING_FOR_SCREEN.has(stage);

  if (stage === "finishing") {
    return (
      <FinishingView uploads={session.uploads} sends={session.sends} onHold={(href) => (heldHref.current = href)}>
        {finishedView}
      </FinishingView>
    );
  }
  return (
    <RecordLayout
      title={title}
      barEnd={
        <>
          <RecordMic media={media} micCheck={micCheck} />
          {stage === "recording" ? <RecordingClock elapsedMs={session.clockMs} /> : null}
        </>
      }
      code={<CodeArea token={token} files={files} readme={readme} />}
      panel={
        <RecordPanel
          session={session}
          timing={timing}
          questions={questions}
          isResume={isResume}
          exploreLeftMs={exploreLeftMs}
          isWaitingForDevices={wantsRecording && (screen.stream === null || media.stream === null || !micCheck.isReady)}
          nextQuestion={initialProgress.nextIndex + 1}
          onStartNow={() => setStartRequested(true)}
        />
      }
      camera={<CameraPreview stream={media.stream} error={media.error} onRetry={media.retry} />}
      overlay={
        needsScreen ? (
          <ShareScreenModal
            mode={shareMode(stage, isResume)}
            nextQuestion={initialProgress.nextIndex + 1}
            questionCount={questions.length}
            exploreLeftMs={exploreLeftMs}
            problem={screen.problem}
            isAsking={screen.isAsking}
            onShare={screen.share}
          />
        ) : null
      }
    />
  );
}
