/** Who the sidebar's user row shows, from the login: the layout's first paint and the refresh after each click. */
import { TEAM_TEXT } from "../../components/team/texts.ts";
import type { ShellActor } from "../admin/sidebar.ts";
import { type Actor, ROLE_LABELS, roleOf } from "../team/schema.ts";

/** The user row's name, avatar, role and email; the shared password shows as its own name and no email. */
export const shellActorOf = (actor: Actor): ShellActor => ({
  name: actor.kind === "member" ? actor.member.name : TEAM_TEXT.breakGlassName,
  displayName: actor.kind === "member" ? (actor.member.displayName ?? null) : null,
  role: ROLE_LABELS[roleOf(actor)],
  email: actor.kind === "member" ? actor.member.email : null,
});
