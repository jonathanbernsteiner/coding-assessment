/** What a role change did, in one line for the server log (the role history). Pure. */
import type { Actor } from "../history/actor.ts";
import { employmentTypeLabel } from "./options.ts";
import type { Role } from "./schema.ts";

const arrow = (from: string, to: string) => `${from} → ${to}`;

function fieldChanges(before: Role, after: Role): readonly string[] {
  return [
    ...(before.title === after.title ? [] : [`title ${arrow(before.title, after.title)}`]),
    ...(before.team === after.team ? [] : [`team ${arrow(before.team, after.team)}`]),
    ...(before.locations.join(", ") === after.locations.join(", ") ? [] : [`locations ${arrow(before.locations.join(", "), after.locations.join(", "))}`]),
    ...(before.employmentType === after.employmentType ? [] : [`employment type ${arrow(employmentTypeLabel(before.employmentType), employmentTypeLabel(after.employmentType))}`]),
    ...(before.isOpen === after.isOpen ? [] : [after.isOpen ? "reopened" : "marked as filled"]),
  ];
}

/** "Role qa-role: deleted (by Max)" */
export function describeRoleDeletion(role: Role, actor: Actor | null): string {
  return `Role ${role.id}: deleted${actor === null ? "" : ` (by ${actor.name})`}`;
}

/** "Role software-engineer: created (by Max)", "...: title A → B; marked as filled (by Max)"; "no changes" when nothing differs. */
export function describeRoleChange(before: Role | null, after: Role, actor: Actor | null): string {
  const changes = before === null ? ["created"] : fieldChanges(before, after);
  const by = actor === null ? "" : ` (by ${actor.name})`;
  return `Role ${after.id}: ${changes.length === 0 ? "no changes" : changes.join("; ")}${by}`;
}
