/** Setup keeps at least one question once a candidate is invited (test runs aside), and restores only a kept draft that fits the form. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveChallengeConfigurationAction } from "../app/r/assessments/[id]/actions.ts";
import { logInAction } from "../app/r/login/actions.ts";
import { fieldErrorsOf, parseKeptDraft } from "../components/admin/challenges/configuration-draft.ts";
import { hasCandidateInvites } from "../lib/challenges/catalog.ts";
import { CHALLENGE_FORM_MESSAGES, challengeFormSchemaFor } from "../lib/challenges/schema.ts";
import { createTestRun } from "../lib/services/test-runs.ts";
import { createLocalStores } from "../lib/storage/stores.ts";
import { createTestContext, START, type TestContext } from "./helpers.ts";
import { addActiveMember, createTeamContext, OWNER, SHARED_PASSWORD } from "./team-helpers.ts";

const request = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (request.cookies.has(name) ? { value: request.cookies.get(name) } : undefined),
    set: (name: string, value: string) => request.cookies.set(name, value),
    delete: (options: { readonly name: string }) => request.cookies.delete(options.name),
  }),
  headers: async () => new Headers({ host: "coding-assessment.example.test", "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.7" }),
}));
vi.mock("next/cache", () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));

const FORM = { timeLimitMinutes: 30, deadlineDays: 7, readSeconds: 20, desktopEditors: true, questions: [{ text: "Why?", answerSeconds: 60 }] };
const NONE = { ...FORM, questions: [] };

describe("no questions", () => {
  it("is allowed while nobody is invited, and refused with the 1 to N message once someone is", () => {
    expect(challengeFormSchemaFor(false).safeParse(NONE).success).toBe(true);
    expect(challengeFormSchemaFor(true).safeParse(NONE).error?.issues[0]?.message).toBe(CHALLENGE_FORM_MESSAGES.questionCount);
    expect(CHALLENGE_FORM_MESSAGES.questionCount).toBe("An assessment has 1 to 12 questions.");
    expect(challengeFormSchemaFor(true).safeParse(FORM).success).toBe(true);
    expect(fieldErrorsOf(NONE, false)).toEqual({});
    expect(fieldErrorsOf(NONE, true)).toEqual({ questions: CHALLENGE_FORM_MESSAGES.questionCount });
  });
});

describe("saving Setup", () => {
  let ctx: TestContext;
  beforeEach(async () => {
    ctx = await createTestContext();
    const team = await createTeamContext({ dataDir: ctx.dataDir });
    vi.stubEnv("DATA_DIR", ctx.dataDir);
    vi.stubEnv("REVIEWER_PASSWORD", SHARED_PASSWORD);
    vi.stubEnv("STORAGE_BACKEND", "local");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
    request.cookies.clear();
    await addActiveMember(team.deps, OWNER);
    const form = new FormData();
    form.set("email", OWNER.email);
    form.set("password", OWNER.password);
    form.set("next", "/r/assessments/library-loans");
    await logInAction({ error: null }, form).catch(() => undefined);
  });
  afterEach(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  const version = async () => (await createLocalStores(ctx.dataDir).challenges.get("library-loans")).version;

  it("takes no questions with only test runs, and refuses it once a candidate is invited", async () => {
    await createTestRun(ctx.deps, "library-loans");
    expect(hasCandidateInvites(await ctx.deps.invites.listByStatus(["invited"]), "library-loans")).toBe(false);
    expect(await saveChallengeConfigurationAction("library-loans", await version(), NONE)).toMatchObject({ ok: true, challenge: { questions: [] } });
    await saveChallengeConfigurationAction("library-loans", await version(), FORM);
    await ctx.newInvite();
    expect(await saveChallengeConfigurationAction("library-loans", await version(), NONE)).toEqual({ ok: false, message: CHALLENGE_FORM_MESSAGES.questionCount });
    expect((await createLocalStores(ctx.dataDir).challenges.get("library-loans")).questions).toHaveLength(1);
  });
});

describe("a kept Setup draft", () => {
  it("comes back as it was typed, a half-written question and an off switch included", () => {
    const draft = { ...FORM, desktopEditors: false, questions: [...FORM.questions, { text: "", answerSeconds: 120 }] };
    expect(parseKeptDraft(JSON.stringify({ version: 3, draft }))).toEqual({ version: 3, draft });
  });

  it("is dropped when it is from before desktopEditors existed, or not a draft at all", () => {
    const { desktopEditors: _missing, ...older } = FORM;
    expect(parseKeptDraft(JSON.stringify({ version: 3, draft: older }))).toBeNull();
    expect(parseKeptDraft(JSON.stringify({ version: 3, draft: { ...FORM, timeLimitMinutes: "30" } }))).toBeNull();
    expect(parseKeptDraft(JSON.stringify({ draft: FORM }))).toBeNull();
    expect(parseKeptDraft("{not json")).toBeNull();
  });
});
