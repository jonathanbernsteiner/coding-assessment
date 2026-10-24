/** The fixed choices of the role forms (New role, the Details card): teams, locations and the employment types with their labels. Pure. */
import { EMPLOYMENT_TYPES, type EmploymentType } from "./schema.ts";

/** One choice of a form select: the stored value and what the person reads (the shape the Select primitive takes). */
export interface RoleOption {
  readonly value: string;
  readonly label: string;
}

export const TEAMS = ["Engineering", "Product", "Operations", "Sales"] as const;
export const LOCATIONS = ["Munich", "Remote", "Remote"] as const;

export const EMPLOYMENT_TYPE_LABELS: Readonly<Record<EmploymentType, string>> = {
  full_time: "Full Time",
  part_time: "Part Time",
  intern: "Intern",
  contract: "Contract",
};

export const employmentTypeLabel = (type: EmploymentType): string => EMPLOYMENT_TYPE_LABELS[type];

const plainOptions = (values: readonly string[]): readonly RoleOption[] => values.map((value) => ({ value, label: value }));

/** A stored value outside the fixed list (an older record) stays choosable, so the form shows what is saved. */
const withCurrent = (options: readonly RoleOption[], current: string | undefined): readonly RoleOption[] =>
  current === undefined || current === "" || options.some((option) => option.value === current) ? options : [{ value: current, label: current }, ...options];

export const teamOptions = (current?: string): readonly RoleOption[] => withCurrent(plainOptions(TEAMS), current);
export const locationOptions = (current?: string): readonly RoleOption[] => withCurrent(plainOptions(LOCATIONS), current);
export const employmentTypeOptions = (): readonly RoleOption[] => EMPLOYMENT_TYPES.map((value) => ({ value, label: EMPLOYMENT_TYPE_LABELS[value] }));
