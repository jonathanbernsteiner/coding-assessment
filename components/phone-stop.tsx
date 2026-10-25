import { CANDIDATE_TEXT } from "./candidate-texts.ts";
import { MonitorIcon } from "./icons.tsx";

/**
 * What a phone or tablet shows instead of the permissions check: it can't share a
 * screen, so nothing to set up here. Shown on touch-only devices by app/globals.css (.phone-only);
 * a computer in a narrow window gets the normal check.
 */
export function PhoneStop() {
  return (
    <section className="card phone-only phone-stop" aria-labelledby="phone-stop-title">
      <span className="phone-stop-icon">
        <MonitorIcon />
      </span>
      <h2 id="phone-stop-title">{CANDIDATE_TEXT.phoneTitle}</h2>
      <p>{CANDIDATE_TEXT.phoneNeeds}</p>
      <p className="muted">{CANDIDATE_TEXT.phoneWhy}</p>
    </section>
  );
}
