import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { inviteTokenSchema } from "../../../lib/invite/schema.ts";
import { appContext } from "../../../lib/server/app-context.ts";

interface CandidateLinkLayoutProps {
  readonly children: ReactNode;
  readonly params: Promise<{ token: string }>;
}

/**
 * A link that is malformed or belongs to no invite answers HTTP 404. Checked here,
 * before the page's loading screen streams, because a 404 can no longer be sent once it has. The
 * read is the one the page makes anyway (the request's stores remember it). Withdrawn invites exist,
 * so their page still says they were withdrawn.
 */
export default async function CandidateLinkLayout({ children, params }: CandidateLinkLayoutProps) {
  const token = inviteTokenSchema.safeParse((await params).token);
  if (!token.success || (await appContext().deps.invites.findByToken(token.data)) === null) notFound();
  return children;
}
