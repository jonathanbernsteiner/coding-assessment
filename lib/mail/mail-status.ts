/** What Settings > Emails says about sending: on through Resend, the local outbox folder, or off and why. Pure. */
import { senderAddressOf } from "./sender.ts";
import type { MailSetup } from "./setup.ts";

export type MailStatus =
  | { readonly kind: "resend"; readonly from: string; readonly address: string }
  | { readonly kind: "outbox"; readonly dir: string; readonly address: string }
  | { readonly kind: "off"; readonly problem: string };

export function mailStatusOf(setup: MailSetup): MailStatus {
  if (!setup.isReady) return { kind: "off", problem: setup.problem };
  if (setup.backend === "outbox") return { kind: "outbox", dir: setup.dir, address: senderAddressOf(setup.from) };
  return { kind: "resend", from: setup.from, address: senderAddressOf(setup.from) };
}

/** The address emails come from, for the preview's From line; null while sending is off. */
export const senderAddressOfStatus = (status: MailStatus): string | null => (status.kind === "off" ? null : status.address);
