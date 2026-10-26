import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { findInviteByReviewId, reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";

interface ReviewLayoutProps {
  readonly children: ReactNode;
  readonly params: Promise<{ reviewId: string }>;
}

/**
 * An unknown review id answers HTTP 404, checked before the page's loading screen
 * streams. The login decides first, so nobody outside learns which ids exist: the candidate list is read
 * beside the login check (one round trip instead of two) and looked at only once the login passed. The
 * read is the page's own (the request's memo).
 */
export default async function ReviewLayout({ children, params }: ReviewLayoutProps) {
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) notFound();
  const [login, found] = await Promise.allSettled([requireReviewer(`/r/${id.data}`), findInviteByReviewId(reviewerStores(), id.data)]);
  if (login.status === "rejected") throw login.reason;
  if (found.status === "rejected") throw found.reason;
  if (found.value === null) notFound();
  return children;
}
