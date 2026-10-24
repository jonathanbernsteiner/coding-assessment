import { CHIP_TONES, type DashboardCard } from "../../lib/dashboard/cards.ts";

/**
 * One assessment: title, company, due day, time limit, status chip, a line once submitted, and its
 * link (Open Assessment ›, Continue walkthrough › while the video is missing, a plain View › once expired).
 */
export function AssessmentCard({ card }: { readonly card: DashboardCard }) {
  return (
    <article className="assessment-card" aria-label={card.title}>
      <div className="assessment-card-head">
        <h3>{card.title}</h3>
        <span className={`chip chip-${CHIP_TONES[card.chip]}`}>{card.chip}</span>
      </div>
      <p className="muted assessment-company">{card.company}</p>
      <p className="assessment-facts">
        <span>{card.due}</span>
        <span>{card.timeLimit}</span>
      </p>
      {card.note === null ? null : <p className={`assessment-note assessment-note-${card.note.tone}`}>{card.note.text}</p>}
      <a className={card.action.isPrimary ? "button primary assessment-open" : "assessment-link"} href={card.href}>
        {card.action.label} ›
      </a>
    </article>
  );
}
