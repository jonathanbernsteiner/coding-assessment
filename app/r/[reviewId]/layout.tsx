import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { reviewIdSchema } from "../../../lib/review/identity.ts";
import { findInviteByReviewId, reviewerStores } from "../../../lib/server/review-page.ts";
import { requireReviewer } from "../../../lib/server/reviewer-session.ts";

interface ReviewLayoutProps {
  readonly children: ReactNode;
  readonly params: Promise<{ reviewId: string }>;
}

export default async function ReviewLayout({ children, params }: ReviewLayoutProps) {
  const id = reviewIdSchema.safeParse((await params).reviewId);
  if (!id.success) notFound();
  await requireReviewer(`/r/${id.data}`);
  if ((await findInviteByReviewId(reviewerStores(), id.data)) === null) notFound();
  return children;
}
