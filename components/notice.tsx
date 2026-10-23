import type { ReactNode } from "react";

interface NoticeProps {
  readonly title: string;
  readonly children?: ReactNode;
}

/** A plain card with a heading and a line or two: invalid link, expired, booting, submitting. */
export function Notice({ title, children }: NoticeProps) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
