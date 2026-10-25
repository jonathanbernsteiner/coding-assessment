import { LoadingPage } from "../../../components/admin/ui/loading-page.tsx";

/** The candidate frame paints at once; the page follows once the invite is read. */
export default function Loading() {
  return <LoadingPage hasTopbar={false} />;
}
