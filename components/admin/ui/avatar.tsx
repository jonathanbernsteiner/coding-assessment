import { classNames } from "./class-names.ts";

/** A teammate's round avatar with their initials: the sidebar's user row, the Team table, a note. */
export function Avatar({ initials, title, className }: { readonly initials: string; readonly title?: string; readonly className?: string }) {
  return (
    <span className={classNames("admin-avatar", className)} aria-hidden="true" title={title}>
      {initials}
    </span>
  );
}
