import { LoadingPage } from "../../../components/admin/ui/loading-page.tsx";

/** The settings frame (topbar and section nav) paints at once; the section's content follows. */
export default function Loading() {
  return <LoadingPage hasTopbar={false} />;
}
