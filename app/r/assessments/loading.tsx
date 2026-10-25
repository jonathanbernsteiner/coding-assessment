import { LoadingPage } from "../../../components/admin/ui/loading-page.tsx";

/** Streams the shell first: this stands in for the page until its data has loaded. */
export default function Loading() {
  return <LoadingPage />;
}
