/**
 * A whole row or card as a click target (Submissions rows, board cards) leaves alone a click that lands on something
 * with its own meaning: a link, a control, the open menu, or a dialog the row opened, which sits inside it in the page
 * (a click in Reopen walkthrough's text must not open the review). Pure.
 */
const OWN_MEANING = "a, button, input, select, textarea, label, dialog, [role='menu'], [role='dialog']";

export const hasOwnMeaning = (target: EventTarget | null): boolean => target instanceof Element && target.closest(OWN_MEANING) !== null;
