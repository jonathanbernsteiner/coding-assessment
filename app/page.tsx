import { CandidateFrame } from "../components/candidate-frame.tsx";
import { COMPANY } from "../lib/assessment.ts";

export default function Home() {
  return (
    <CandidateFrame>
      <section className="card">
        <h2>{COMPANY} assessments</h2>
        <p className="muted">Open the link from your invitation to start your assessment.</p>
      </section>
    </CandidateFrame>
  );
}
