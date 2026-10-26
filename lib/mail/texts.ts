import type { Placeholder } from "./template.ts";

/** What each placeholder stands for, for the settings page. */
export const PLACEHOLDER_HINTS: Readonly<Record<Placeholder, string>> = {
  name: "Full name",
  firstName: "First name",
  assessmentTitle: "Assessment title",
  challengeTitle: "Assessment title",
  deadline: "Due date and time",
  timeLimit: "Time once started, \"30 minutes\"",
  link: "The button (alone on a line) or the link",
  inviter: "Who sent it (your name)",
  role: "Owner or Reviewer",
  linkHours: "Hours the link works",
  company: "Company name (Organisation)",
  contactEmail: "Candidate contact (Organisation)",
};
