/** The two matches every list's search and filters use. Pure. */

/** The search matches the name or the email, in any letter case; an empty search matches everyone. */
export function matchesNameOrEmail(item: { readonly name: string; readonly email: string }, query: string): boolean {
  const needle = query.trim().toLowerCase();
  return needle === "" || item.name.toLowerCase().includes(needle) || item.email.toLowerCase().includes(needle);
}

/** Nothing ticked lets every value through. */
export const isTicked = <T extends string>(ticked: readonly T[], value: T): boolean => ticked.length === 0 || ticked.includes(value);
