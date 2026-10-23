import { ASSESSMENT } from "../lib/assessment.ts";

export default function Home() {
  return (
    <section className="card">
      <h2>{ASSESSMENT.company} assessments</h2>
      <p className="muted">Open the link from your invitation to start your assessment.</p>
    </section>
  );
}
