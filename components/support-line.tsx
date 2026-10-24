import { SUPPORT_EMAIL } from "../lib/assessment.ts";

/** Who to write to, linked: under the expired and invalid link notices, as the walkthrough intro does. */
export function SupportLine() {
  return (
    <p className="muted">
      Questions? Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
    </p>
  );
}
