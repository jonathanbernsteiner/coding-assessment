import { classNames } from "./class-names.ts";

interface CountPillProps {
  readonly count: number | string;
  /** Shown on hover: what the number counts. */
  readonly title?: string;
  readonly className?: string;
}

/** A number next to a card title or a tab: mono 12 px muted on the muted fill, 4 px corners. */
export function CountPill({ count, title, className }: CountPillProps) {
  return (
    <span className={classNames("ui-count", className)} title={title}>
      {count}
    </span>
  );
}
