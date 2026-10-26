/** The choices of the role forms (New role, the Details card): teams and locations (the fixed ones plus every one a role already uses), and the employment types with their labels. Pure. */
import { EMPLOYMENT_TYPES, type EmploymentType, type Role } from "./schema.ts";

/** One choice of a form select: the stored value and what the person reads (the shape the Select primitive takes). */
export interface RoleOption {
  readonly value: string;
  readonly label: string;
}

export const TEAMS = ["Engineering", "Product", "Operations", "Sales"] as const;
export const LOCATIONS = ["Munich", "Remote", "Remote"] as const;

/** The chip and column text of each employment type: "Full Time" on the board. */
const EMPLOYMENT_TYPE_LABELS: Readonly<Record<EmploymentType, string>> = {
  full_time: "Full Time",
  part_time: "Part Time",
  intern: "Intern",
  contract: "Contract",
};

export const employmentTypeLabel = (type: EmploymentType): string => EMPLOYMENT_TYPE_LABELS[type];

/** What the pickers offer besides the fixed lists: every team and location a role already has, so a typed one is there for the next role. */
export interface KnownChoices {
  readonly teams: readonly string[];
  readonly locations: readonly string[];
}

/** The fixed values first, then the others in the order the roles use them, each once in any letter case. */
function merged(fixed: readonly string[], used: readonly string[]): readonly string[] {
  return used.reduce<readonly string[]>((all, value) => (all.some((known) => known.toLowerCase() === value.toLowerCase()) ? all : [...all, value]), fixed);
}

export function knownChoicesOf(roles: readonly Pick<Role, "team" | "locations">[]): KnownChoices {
  return { teams: merged(TEAMS, roles.map((role) => role.team)), locations: merged(LOCATIONS, roles.flatMap((role) => role.locations)) };
}

export const employmentTypeOptions = (): readonly RoleOption[] => EMPLOYMENT_TYPES.map((value) => ({ value, label: EMPLOYMENT_TYPE_LABELS[value] }));
