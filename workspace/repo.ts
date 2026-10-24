import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import type { Challenge } from "../lib/challenges/schema.ts";
import {
  CANDIDATE_GIT_IDENTITY,
  COPY_SKIP_NAMES,
  PYTHON_VERSION,
  repoDirOf,
  STARTER_COMMIT_MESSAGE,
  starterAuthorOf,
  starterDirOf,
} from "./config.ts";
import { errorMessage, runScript } from "./run-script.ts";

const FILE_MODE_BITS = 0o777;

interface RepoFile {
  readonly path: string;
  readonly content: Buffer;
  readonly mode: number;
}

function isSkipped(relativePath: string): boolean {
  return relativePath.split(sep).some((segment) => COPY_SKIP_NAMES.has(segment));
}

/** Every file of challenges/<id>/starter, at its place under the sandbox repo folder. */
export async function readStarterFiles(challengeId: string): Promise<readonly RepoFile[]> {
  const starterDir = starterDirOf(challengeId);
  const entries = await readdir(starterDir, { recursive: true, withFileTypes: true }).catch((error: unknown) => {
    throw new Error(`Could not read starter folder ${starterDir}: ${errorMessage(error)}`, { cause: error });
  });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((absolutePath) => !isSkipped(relative(starterDir, absolutePath)));

  if (files.length === 0) throw new Error(`Starter folder ${starterDir} has no files`);

  const repoDir = repoDirOf(challengeId);
  return Promise.all(
    files.map(async (absolutePath) => ({
      path: `${repoDir}/${relative(starterDir, absolutePath).split(sep).join("/")}`,
      content: await readFile(absolutePath),
      mode: (await stat(absolutePath)).mode & FILE_MODE_BITS,
    })),
  );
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
const pythonEnvScript = (repoDir: string) => `
cd ${repoDir}
uv sync --frozen --python ${PYTHON_VERSION} --quiet
`;

/** Copies challenges/<id>/starter into the sandbox as a git repo with one "starter" commit, then builds its venv. */
export async function prepareRepo(sandbox: Sandbox, challenge: Pick<Challenge, "id" | "title">): Promise<void> {
  const files = await readStarterFiles(challenge.id);
  await sandbox.writeFiles(files.map((file) => ({ ...file }))).catch((error: unknown) => {
    throw new Error(`Copying ${files.length} challenge files failed: ${errorMessage(error)}`, { cause: error });
  });
  await runScript(sandbox, "Create starter commit", gitInitScript(challenge));
  await runScript(sandbox, `Install Python ${PYTHON_VERSION} environment`, pythonEnvScript(repoDirOf(challenge.id)));
}
