import { CandidateFrame } from "../components/candidate-frame.tsx";
import { Notice } from "../components/notice.tsx";
import { SupportLine } from "../components/support-line.tsx";
import { currentOrganisation } from "../lib/server/organisation.ts";

/** Any address the app does not have, in the app's own look instead of Next.js' bare 404 page. */
export default async function NotFound() {
  const { contactEmail } = await currentOrganisation();
  return (
    <CandidateFrame>
      <Notice title="Page not found">
        <p>This page doesn&apos;t exist. Please check the address, or use the link from your invitation email.</p>
        <SupportLine contact={contactEmail} />
      </Notice>
    </CandidateFrame>
  );
}
