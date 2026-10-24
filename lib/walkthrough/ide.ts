/** The record page's browser IDE as the IDE route reports it; shared by the route and the page. */
import { z } from "zod";

/** ready: open it in the page. starting: ask again shortly. unavailable: no repo to show (read-only view). */
export const ideStateSchema = z.discriminatedUnion("status", [
  /** Sandbox links are https; anything else never reaches the iframe. */
  z.object({ status: z.literal("ready"), url: z.url({ protocol: /^https$/ }) }),
  z.object({ status: z.literal("starting") }),
  z.object({ status: z.literal("unavailable") }),
]);
export type IdeState = z.infer<typeof ideStateSchema>;

export const ideResponseSchema = z.object({ ok: z.literal(true), ide: ideStateSchema });

export function ideApiPath(token: string): string {
  return `/api/walkthrough/${token}/ide`;
}
