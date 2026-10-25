import { InvalidLink } from "../../components/invalid-link.tsx";
import { currentOrganisation } from "../../lib/server/organisation.ts";

/** Malformed or unknown candidate links (app/c/[token]/layout.tsx), with HTTP 404. */
export default async function CandidateLinkNotFound() {
  return <InvalidLink contact={(await currentOrganisation()).contactEmail} />;
}
