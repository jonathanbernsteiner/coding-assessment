"use client";

import type { LinkDelivery } from "../../lib/team/link-delivery.ts";
import type { LinkPurpose } from "../../lib/team/schema.ts";
import { useCopy } from "../use-copy.ts";
import { Button } from "../admin/ui/button.tsx";
import { TEAM_TEXT } from "./texts.ts";

const COPY_LABELS = { idle: "Copy link", copied: "Copied", failed: "Copy failed: select the link" } as const;

function CopyLink({ url }: { readonly url: string }) {
  const { state, copy } = useCopy(url);
  return <Button size="sm" onClick={copy}>{COPY_LABELS[state]}</Button>;
}

interface LinkBoxProps {
  readonly delivery: LinkDelivery;
  readonly purpose: LinkPurpose;
}

/** The setup or reset link to copy and send privately; once emailed, just where it went. A failed email says so above the link. */
export function LinkBox({ delivery, purpose }: LinkBoxProps) {
  if (delivery.method === "email") return <p role="status">{TEAM_TEXT.emailedText(delivery.to)}</p>;
  return (
    <>
      {delivery.problem === undefined ? null : <p className="error" role="alert">{delivery.problem}</p>}
      <p role="status">{TEAM_TEXT.linkText}</p>
      {purpose === "reset" ? <p className="team-hint">{TEAM_TEXT.resetNote}</p> : null}
      <div className="team-link">
        <code>{delivery.url}</code>
        <CopyLink url={delivery.url} />
      </div>
    </>
  );
}
