export const SMALL_SCREEN_TEXT = "You need a computer with Chrome, Edge or Firefox for this assessment.";

/** Shown on small screens only (app/globals.css), above every candidate page. */
export function SmallScreenNote() {
  return (
    <p className="small-screen-note" role="note">
      {SMALL_SCREEN_TEXT}
    </p>
  );
}
