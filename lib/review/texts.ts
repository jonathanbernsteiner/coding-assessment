/** What the review page's numbers say (lib/review/stat-tiles.ts), in one place. */
export const TILE_TEXT = {
  commits: "Commits",
  commitsSub: "this session",
  files: "Files touched",
  filesSub: "against the starter",
  session: "Session",
  sessionOf: (limit: string) => `of ${limit}`,
  sessionRunning: (limit: string) => `of ${limit}, running`,
  /** Not submitted yet with the whole limit used: the clock no longer runs (the automatic submit is due). */
  sessionTimeUp: (limit: string) => `of ${limit}, time up`,
  /** Withdrawn while working: the clock stopped there. */
  sessionStopped: (limit: string) => `of ${limit}, stopped when withdrawn`,
  neverOpened: "workspace never opened",
  underAMinute: "<1m",
  /** "WALKTHROUGH" over "2/7" over "questions answered". */
  answers: "Walkthrough",
  answersOf: (answered: number, total: number) => `${answered}/${total}`,
  accountedFor: "questions answered",
  videoMissing: "video missing",
  submitted: "Submitted",
  timeRanOut: "time ran out",
} as const;
