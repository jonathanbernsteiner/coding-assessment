import type { Role } from "./schema.ts";

/** Role records, one per id: JSON files for local dev, the `roles` table when hosted. */
export interface RoleRepository {
  /** The stored record; null while no role has this id. */
  get(id: string): Promise<Role | null>;
  /** Every stored record, in no particular order. */
  list(): Promise<readonly Role[]>;
  /**
   * Creates the record (expectedVersion null) or replaces it only while its version still equals
   * expectedVersion (compare and set). False when someone saved first, or the id is taken already.
   */
  save(role: Role, expectedVersion: number | null): Promise<boolean>;
  /** Removes the record only while its version still equals expectedVersion. False when someone saved first or it is gone. */
  delete(id: string, expectedVersion: number): Promise<boolean>;
}
