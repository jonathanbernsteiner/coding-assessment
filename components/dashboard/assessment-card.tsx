import { CHIP_TONES, DASHBOARD_TEXT, type DashboardCard } from "../../lib/dashboard/cards.ts";

/** One assessment: title, company, due day, time limit, status chip and Open Assessment ›. */
export function AssessmentCard({ card }: { readonly card: DashboardCard }) {
  return (
    <article className="assessment-card" aria-label={card.title}>
      <div className="assessment-card-head">
        <h3>{card.title}</h3>
        <span className={`chip chip-${CHIP_TONES[card.chip]}`}>{card.chip}</span>
      </div>
      <p className="muted">{card.company}</p>
      <p className="assessment-facts">
        <span>{card.due}</span>
        <span>{card.timeLimit}</span>
      </p>
      {card.submitted === null ? null : <p className="assessment-submitted">{card.submitted}</p>}
      <a className="button primary assessment-open" href={card.href}>
        {DASHBOARD_TEXT.open} ›
      </a>
    </article>
  );
}
