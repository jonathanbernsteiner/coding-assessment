import type { ReactNode } from "react";
import { CandidateFrame } from "../../components/candidate-frame.tsx";

export default function CandidateLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <CandidateFrame>{children}</CandidateFrame>;
}
