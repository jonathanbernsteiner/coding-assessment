import { CANDIDATE_TEXT } from "./candidate-texts.ts";

/**
 * On a phone or tablet (app/globals.css .phone-only), above the pages that still need a computer: the
 * workspace page, the walkthrough intro and the record page. The start page says it
 * with its own card (PhoneStop); a done, expired or invalid link has nothing left to set up.
 */
export function SmallScreenNote() {
  return (
    <p className="small-screen-note phone-only" role="note">
      {CANDIDATE_TEXT.phoneNeeds}
    </p>
  );
}
