/** The id of a new role from its title: "Software Engineer" → "software-engineer". Pure. */
import { MAX_ROLE_ID_LENGTH, ROLE_ID_PATTERN } from "./schema.ts";

/** An id must start with a letter; a title that starts with a digit or has no letters gets this in front. */
const PREFIX = "role-";

export function slugOf(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  const started = /^[a-z]/.test(slug) ? slug : `${PREFIX}${slug}`;
  const cut = started.slice(0, MAX_ROLE_ID_LENGTH).replace(/-+$/, "");
  if (!ROLE_ID_PATTERN.test(cut)) return `${PREFIX}${Date.now().toString(36)}`;
  return cut;
}
