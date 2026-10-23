import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Sandbox } from "@vercel/sandbox";
import {
  CANDIDATE_GIT_IDENTITY,
  COPY_SKIP_NAMES,
  LOCAL_CHALLENGE_DIR,
  PYTHON_VERSION,
  REPO_DIR,
  STARTER_AUTHOR,
  STARTER_COMMIT_MESSAGE,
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

async function readChallengeFiles(): Promise<readonly RepoFile[]> {
  const entries = await readdir(LOCAL_CHALLENGE_DIR, { recursive: true, withFileTypes: true }).catch(
    (error: unknown) => {
      throw new Error(`Could not read challenge folder ${LOCAL_CHALLENGE_DIR}: ${errorMessage(error)}`);
    },
  );
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((absolutePath) => !isSkipped(relative(LOCAL_CHALLENGE_DIR, absolutePath)));

  if (files.length === 0) throw new Error(`Challenge folder ${LOCAL_CHALLENGE_DIR} has no files`);

  return Promise.all(
    files.map(async (absolutePath) => ({
      path: `${REPO_DIR}/${relative(LOCAL_CHALLENGE_DIR, absolutePath).split(sep).join("/")}`,
      content: await readFile(absolutePath),
      mode: (await stat(absolutePath)).mode & FILE_MODE_BITS,
    })),
  );
}

const GIT_INIT_SCRIPT = `
cd ${REPO_DIR}
git init -q -b main
git add -A
git -c user.name="${STARTER_AUTHOR.name}" -c user.email="${STARTER_AUTHOR.email}" commit -q -m "${STARTER_COMMIT_MESSAGE}"
git config user.name "${CANDIDATE_GIT_IDENTITY.name}"
git config user.email "${CANDIDATE_GIT_IDENTITY.email}"
`;

// uv fetches Python ${PYTHON_VERSION} itself; .venv carries its own .gitignore, so git stays clean.
const PYTHON_ENV_SCRIPT = `
cd ${REPO_DIR}
uv sync --frozen --python ${PYTHON_VERSION} --quiet
`;

/** Copies challenge/ into the sandbox as a git repo with one "starter" commit, then builds its venv. */
export async function prepareRepo(sandbox: Sandbox): Promise<void> {
  const files = await readChallengeFiles();
  await sandbox.writeFiles(files.map((file) => ({ ...file }))).catch((error: unknown) => {
    throw new Error(`Copying ${files.length} challenge files failed: ${errorMessage(error)}`, { cause: error });
  });
  await runScript(sandbox, "Create starter commit", GIT_INIT_SCRIPT);
  await runScript(sandbox, `Install Python ${PYTHON_VERSION} environment`, PYTHON_ENV_SCRIPT);
}
