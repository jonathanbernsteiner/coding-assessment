import { InvalidLink } from "../../../components/invalid-link.tsx";
import { currentOrganisation } from "../../../lib/server/organisation.ts";

/** Malformed or unknown candidate links. */
export default async function CandidateNotFound() {
  return <InvalidLink contact={(await currentOrganisation()).contactEmail} />;
}
