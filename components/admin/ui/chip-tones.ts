/** Chip tones and the status chips' labels, as plain data (no React). */

/** The tones; each maps to one pair of the chip palette in app/tokens.css (neutral slate, info indigo, good and excellent green, warning yellow, caution amber, bad red, accent violet). */
export const CHIP_TONES = ["neutral", "info", "good", "excellent", "warning", "caution", "bad", "accent"] as const;
export type BaseTone = (typeof CHIP_TONES)[number];

/** The first names of the tones, still used by older pages; each is one base tone. */
export const TONE_ALIASES = { success: "good", danger: "bad", progress: "warning", submitted: "info", walkthrough: "accent" } as const;
export type ChipTone = BaseTone | keyof typeof TONE_ALIASES;

/**
 * The candidate statuses: Not started, the In progress chip
 * that counts under it, Review pending, Reviewed, Expired.
 */
export const CHIP_STATUSES = ["not_started", "in_progress", "review_pending", "reviewed", "expired"] as const;
export type ChipStatus = (typeof CHIP_STATUSES)[number];

export interface ChipLook {
  readonly label: string;
  readonly tone: BaseTone;
}

export const STATUS_CHIPS: Readonly<Record<ChipStatus, ChipLook>> = {
  not_started: { label: "Not started", tone: "neutral" },
  in_progress: { label: "In progress", tone: "neutral" },
  review_pending: { label: "Review pending", tone: "caution" },
  reviewed: { label: "Reviewed", tone: "good" },
  expired: { label: "Expired", tone: "neutral" },
};

const isAlias = (name: string): name is keyof typeof TONE_ALIASES => Object.hasOwn(TONE_ALIASES, name);

/** Any tone name (a base tone or an alias) as the base tone; anything else is neutral. */
export function chipToneOf(name: string): BaseTone {
  if (isAlias(name)) return TONE_ALIASES[name];
  return CHIP_TONES.find((tone) => tone === name) ?? "neutral";
}
