import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import { DISK_STARTER_SOURCE, type StarterFile, type StarterSource } from "../lib/challenges/starter-source.ts";
import { CANDIDATE_GIT_IDENTITY, PYTHON_VERSION, repoDirOf, STARTER_COMMIT_MESSAGE, starterAuthorOf } from "./config.ts";
import { errorMessage, runScript } from "./run-script.ts";

interface RepoFile {
  readonly path: string;
  readonly content: Buffer;
  readonly mode: number;
}

/** The starter files at their place under the sandbox repo folder. */
const inRepo = (challengeId: string, files: readonly StarterFile[]): readonly RepoFile[] => files.map((file) => ({ ...file, path: `${repoDirOf(challengeId)}/${file.path}` }));

/** Every file of challenges/<id>/starter, at its place under the sandbox repo folder (the registered seeds; uploaded challenges go through a StarterSource). */
export async function readStarterFiles(challengeId: string): Promise<readonly RepoFile[]> {
  return inRepo(challengeId, await DISK_STARTER_SOURCE.read({ id: challengeId, starterArchive: null }));
}

function gitInitScript(challenge: Pick<Challenge, "id" | "title">): string {
  const author = starterAuthorOf(challenge);
  return `
cd ${repoDirOf(challenge.id)}
git init -q -b main
git add -A
git -c user.name="${author.name}" -c user.email="${author.email}" commit -q -m "${STARTER_COMMIT_MESSAGE}"
git config user.name "${CANDIDATE_GIT_IDENTITY.name}"
git config user.email "${CANDIDATE_GIT_IDENTITY.email}"
`;
}

// uv fetches Python ${PYTHON_VERSION} itself; .venv carries its own .gitignore, so git stays clean.
// An uploaded starter without a pyproject.toml gets no venv; one without a uv.lock resolves fresh.
const pythonEnvScript = (repoDir: string) => `
cd ${repoDir}
if [ -f pyproject.toml ]; then
  if [ -f uv.lock ]; then uv sync --frozen --python ${PYTHON_VERSION} --quiet; else uv sync --python ${PYTHON_VERSION} --quiet; fi
fi
`;

/** Copies the challenge's starter into the sandbox as a git repo with one "starter" commit, then builds its venv. */
export async function prepareRepo(sandbox: Sandbox, challenge: Pick<Challenge, "id" | "title" | "starterArchive">, starter: StarterSource = DISK_STARTER_SOURCE): Promise<void> {
  const files = inRepo(challenge.id, await starter.read(challenge));
  await sandbox.writeFiles(files.map((file) => ({ ...file }))).catch((error: unknown) => {
    throw new Error(`Copying ${files.length} challenge files failed: ${errorMessage(error)}`, { cause: error });
  });
  await runScript(sandbox, "Create starter commit", gitInitScript(challenge));
  await runScript(sandbox, `Install Python ${PYTHON_VERSION} environment`, pythonEnvScript(repoDirOf(challenge.id)));
}
