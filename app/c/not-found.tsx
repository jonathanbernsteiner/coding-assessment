import { InvalidLink } from "../../components/invalid-link.tsx";

/** Malformed or unknown candidate links (app/c/[token]/layout.tsx), with HTTP 404. */
export default function CandidateLinkNotFound() {
  return <InvalidLink />;
}
