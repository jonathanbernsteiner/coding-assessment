import Link from "next/link";
import { type Dashboard, DASHBOARD_TABS, DASHBOARD_TEXT, dashboardPath, type DashboardTab } from "../../lib/dashboard/cards.ts";
import { AssessmentCard } from "./assessment-card.tsx";

interface CandidateDashboardProps {
  readonly token: string;
  readonly firstName: string;
  readonly tab: DashboardTab;
  readonly dashboard: Dashboard;
}

const EMPTY: Readonly<Record<DashboardTab, string>> = { ongoing: DASHBOARD_TEXT.emptyOngoing, previous: DASHBOARD_TEXT.emptyPrevious };

/** "Welcome, <first name>", the Ongoing / Previous tabs, and the cards of the open tab. */
export function CandidateDashboard({ token, firstName, tab, dashboard }: CandidateDashboardProps) {
  const cards = dashboard[tab];
  return (
    <div className="candidate-dashboard">
      <h1>{DASHBOARD_TEXT.welcome(firstName)}</h1>
      <nav className="tabs" aria-label="Assessments">
        {DASHBOARD_TABS.map((id) => (
          <Link key={id} className="tab" href={dashboardPath(token, id)} aria-current={id === tab ? "page" : undefined}>
            {DASHBOARD_TEXT.tabs[id]}
          </Link>
        ))}
      </nav>
      {cards.length === 0 ? (
        <p className="card muted">{EMPTY[tab]}</p>
      ) : (
        <div className="assessment-cards">
          {cards.map((card) => (
            <AssessmentCard key={card.token} card={card} />
          ))}
        </div>
      )}
    </div>
  );
}
