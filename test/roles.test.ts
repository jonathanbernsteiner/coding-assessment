/** Roles as records: the schema and forms, the seed, the JSON file store and catalog, and the service rules. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROLE_SEEDS } from "../lib/challenges/roles.ts";
import { describeRoleChange } from "../lib/roles/change-log.ts";
import { createJsonFileRoleRepository } from "../lib/roles/json-file-repository.ts";
import { employmentTypeOptions, knownChoicesOf } from "../lib/roles/options.ts";
import { type Role, roleFormSchema, roleSchema } from "../lib/roles/schema.ts";
import { createRole, markFilled, reopenRole, RoleError, updateRole } from "../lib/roles/service.ts";
import { slugOf } from "../lib/roles/slug.ts";
import { createRoleCatalog, UnknownRoleError } from "../lib/roles/store.ts";
import { createInvite } from "../lib/services/create-invite.ts";
import { createTestContext, type TestContext } from "./helpers.ts";

const SEED = ROLE_SEEDS[0] as Role;
const FORM = { title: "Data Engineer", team: "Operations", locations: ["Munich"], employmentType: "full_time" as const };
const firstMessage = (input: unknown) => roleFormSchema.safeParse(input).error?.issues[0]?.message;

describe("the role schema and forms", () => {
  it("seeds the founding engineer role open, at version 1, from challenges/roles.json", () => {
    expect(SEED).toEqual({ id: "software-engineer", title: "Software Engineer", team: "Engineering", location: "Remote", locations: ["Remote"], employmentType: "full_time", isOpen: true, createdAt: "2026-10-24T00:00:00.000Z", updatedAt: "2026-10-24T00:00:00.000Z", version: 1 });
    expect(roleSchema.safeParse({ ...SEED, employmentType: "Full Time" }).success).toBe(false);
    expect(roleSchema.safeParse({ ...SEED, extra: 1 }).success).toBe(false);
  });

  it("takes the form trimmed and refuses a missing title or a type outside the list, with the message the form shows", () => {
    expect(roleFormSchema.parse({ ...FORM, title: " Data Engineer " })).toEqual(FORM);
    expect(firstMessage({ ...FORM, title: " " })).toBe("Enter the role's title.");
    expect(firstMessage({ ...FORM, employmentType: "freelance" })).toBe("Choose an employment type from the list.");
    expect(firstMessage({ ...FORM, team: "" })).toBe("Pick a team, or type a new one.");
  });

  it("takes several locations, at least one, each once and short", () => {
    expect(roleFormSchema.parse({ ...FORM, locations: [" Remote ", "Munich"] }).locations).toEqual(["Remote", "Munich"]);
    expect(firstMessage({ ...FORM, locations: [] })).toBe("Pick at least one location, or type a new one.");
    expect(firstMessage({ ...FORM, locations: ["Munich", "munich"] })).toBe("Each location once, please.");
    expect(firstMessage({ ...FORM, locations: ["x".repeat(81)] })).toBe("Keep each location under 80 characters.");
    expect(firstMessage({ ...FORM, locations: Array.from({ length: 9 }, (_, index) => `City ${index}`) })).toBe("A role has 8 locations at most.");
    expect(firstMessage({ ...FORM, location: "Munich" })).toMatch(/Unrecognized key/);
  });

  it("reads a record from before several locations as one pick, and keeps the first pick as its location", () => {
    const { locations: _locations, ...older } = SEED;
    expect(roleSchema.parse(older)).toMatchObject({ location: "Remote", locations: ["Remote"] });
    expect(roleSchema.parse({ ...SEED, locations: ["Munich", "Remote"] })).toMatchObject({ location: "Munich", locations: ["Munich", "Remote"] });
    expect(roleSchema.safeParse({ ...SEED, locations: [] }).success).toBe(false);
  });

  it("offers the fixed teams and locations plus every one a role already uses, and the four employment types", () => {
    const known = knownChoicesOf([SEED, { team: "Design", locations: ["Berlin", "munich", "Remote"] }]);
    expect(known.teams).toEqual(["Engineering", "Product", "Operations", "Sales", "Design"]);
    expect(known.locations).toEqual(["Munich", "Remote", "Remote", "Berlin"]);
    expect(employmentTypeOptions().map((option) => option.label)).toEqual(["Full Time", "Part Time", "Intern", "Contract"]);
  });

  it("makes the id from the title", () => {
    expect(slugOf("Software Engineer")).toBe("software-engineer");
    expect(slugOf("  Händler / Sales (DACH) ")).toBe("handler-sales-dach");
    expect(slugOf("2nd Engineer")).toBe("role-2nd-engineer");
    expect(slugOf("a".repeat(80))).toHaveLength(60);
  });
});

describe("the JSON file role store and the catalog", () => {
  let dataDir = "";
  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), "roles-test-"));
  });
  afterEach(() => rm(dataDir, { recursive: true, force: true }));

  it("creates a record once, then replaces it only at the expected version", async () => {
    const repo = createJsonFileRoleRepository(dataDir);
    expect(await repo.get(SEED.id)).toBeNull();
    expect(await repo.save(SEED, null)).toBe(true);
    expect(await repo.save(SEED, null)).toBe(false);
    const next: Role = { ...SEED, isOpen: false, version: 2, updatedAt: "2026-10-25T10:00:00.000Z" };
    expect(await repo.save(next, 3)).toBe(false);
    expect(await repo.save(next, 1)).toBe(true);
    expect((await repo.get(SEED.id))?.isOpen).toBe(false);
    expect(await repo.list()).toEqual([next]);
    await expect(repo.get("../etc")).rejects.toThrow(/Refusing a role id/);
  });

  it("seeds an empty store once and lists the stored roles by title from then on", async () => {
    const repo = createJsonFileRoleRepository(dataDir);
    const catalog = createRoleCatalog(repo);
    expect(await repo.list()).toEqual([]);
    expect(await catalog.list()).toEqual(ROLE_SEEDS);
    expect(await repo.list()).toEqual(ROLE_SEEDS);
    expect(await catalog.find("nope")).toBeNull();
    await expect(catalog.get("nope")).rejects.toThrow(UnknownRoleError);
    const filled: Role = { ...SEED, isOpen: false, version: 2 };
    expect(await catalog.save(filled, 1)).toBe(true);
    expect(await createRoleCatalog(repo).list()).toEqual([filled]);
  });
});

describe("the role service", () => {
  let ctx: TestContext;
  afterEach(async () => ctx.cleanup());
  const depsOf = () => ({ roles: ctx.roles, challenges: ctx.deps.challenges, now: ctx.clock.now });

  it("creates an open role with a unique slug and refuses the same title again, in any case", async () => {
    ctx = await createTestContext();
    const role = await createRole(depsOf(), FORM);
    expect(role).toMatchObject({ ...FORM, location: "Munich", id: "data-engineer", isOpen: true, version: 1, createdAt: ctx.clock.now().toISOString() });
    await expect(createRole(depsOf(), { ...FORM, title: "data engineer" })).rejects.toThrow(new RoleError("A role with this title exists already."));
    await expect(createRole(depsOf(), { ...FORM, title: "Data  Engineer" })).rejects.toThrow(RoleError);
    expect((await ctx.roles.list()).map((item) => item.id)).toEqual(["data-engineer", SEED.id]);
    expect(describeRoleChange(null, role, { id: "m", name: "Max" })).toBe("Role data-engineer: created (by Max)");
  });

  it("saves the details at the expected version and renames the role's challenges with it", async () => {
    ctx = await createTestContext();
    const next = await updateRole(depsOf(), SEED.id, 1, { ...FORM, title: "Founding Engineer", locations: ["Munich", "Remote"] });
    expect(next).toMatchObject({ title: "Founding Engineer", team: "Operations", location: "Munich", locations: ["Munich", "Remote"], version: 2 });
    expect((await ctx.roles.get(SEED.id)).locations).toEqual(["Munich", "Remote"]);
    expect((await ctx.deps.challenges.get("library-loans")).role).toBe("Founding Engineer");
    await expect(updateRole(depsOf(), SEED.id, 1, FORM)).rejects.toThrow("Someone saved this role in the meantime. Reload the page.");
    await expect(updateRole(depsOf(), "nope", 1, FORM)).rejects.toThrow(UnknownRoleError);
    expect(describeRoleChange(SEED, next, null)).toBe("Role software-engineer: title Software Engineer → Founding Engineer; team Engineering → Operations; locations Remote → Munich, Remote");
  });

  it("refuses a title another role already has", async () => {
    ctx = await createTestContext();
    await createRole(depsOf(), FORM);
    await expect(updateRole(depsOf(), SEED.id, 1, { ...FORM, title: "DATA ENGINEER" })).rejects.toThrow("A role with this title exists already.");
  });

  it("fills the last open role, blocks new invites while filled, and takes them again once reopened", async () => {
    ctx = await createTestContext();
    const filled = await markFilled(depsOf(), SEED.id, 1);
    expect(filled).toMatchObject({ isOpen: false, version: 2 });
    expect(describeRoleChange(SEED, filled, null)).toBe("Role software-engineer: marked as filled");
    await expect(markFilled(depsOf(), SEED.id, 2)).rejects.toThrow("This role is already marked as filled.");
    const input = { name: "Ada Lovelace", email: "ada@example.com" };
    await expect(createInvite({ ...ctx.deps, roles: ctx.roles }, input)).rejects.toThrow("New invitations are off until the role is reopened.");
    expect(await ctx.deps.invites.listByEmail("ada@example.com")).toEqual([]);
    // A seed or a script invites without the roles at hand.
    expect((await createInvite({ invites: ctx.deps.invites, challenges: ctx.deps.challenges, now: ctx.deps.now }, input)).name).toBe("Ada Lovelace");
    const reopened = await reopenRole(depsOf(), SEED.id, 2);
    expect(reopened).toMatchObject({ isOpen: true, version: 3 });
    await expect(reopenRole(depsOf(), SEED.id, 3)).rejects.toThrow("This role is already open.");
    expect((await createInvite({ ...ctx.deps, roles: ctx.roles }, { name: "Grace Hopper", email: "grace@example.com" })).name).toBe("Grace Hopper");
  });
});
