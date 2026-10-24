import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inject } from "vitest";
import { createInvite } from "../../lib/services/create-invite.ts";
import type { Deps } from "../../lib/services/deps.ts";
import type { Stores } from "../../lib/storage/stores.ts";
import { createSupabaseTeamStore } from "../../lib/team/storage/supabase.ts";
import type { TeamStore } from "../../lib/team/store.ts";
import { createSupabaseStores } from "../../lib/storage/supabase/stores.ts";
import { createClock, createFakeGateway, type FakeGatewayOptions, type TestContext, TIME_LIMIT_MS } from "../helpers.ts";
import { supabaseCredentials } from "./database.ts";

/** The stores of the app, pointed at this run's throwaway tables and bucket. */
export function testStores(): Stores {
  const { tablePrefix, bucket } = inject("supabaseTest");
  return createSupabaseStores({ ...supabaseCredentials(), tablePrefix, bucket });
}

export const newToken = () => randomBytes(32).toString("hex");

/** The services' test context (test/helpers.ts) on Supabase stores, with the fake sandbox gateway and clock. */
export async function createSupabaseTestContext(options: FakeGatewayOptions = {}): Promise<TestContext> {
  const dataDir = await mkdtemp(join(tmpdir(), "supabase-test-"));
  const clock = createClock();
  const fake = createFakeGateway(options);
  const stores = testStores();
  const deps: Deps = { ...stores, workspaces: fake.gateway, now: clock.now, timeLimitMsOf: () => TIME_LIMIT_MS };
  return {
    deps,
    transcripts: stores.transcripts,
    roles: stores.roles,
    dataDir,
    clock,
    fake,
    cleanup: () => rm(dataDir, { recursive: true, force: true }),
    newInvite: () => createInvite(deps, { name: "Ada Lovelace", email: "ada@example.com" }),
  };
}

/** The team store of the app, pointed at this run's throwaway team tables. */
export function testTeamStore(): TeamStore {
  const { tablePrefix } = inject("supabaseTest");
  return createSupabaseTeamStore({ ...supabaseCredentials(), tablePrefix });
}
