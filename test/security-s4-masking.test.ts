/**
 * Secret masking runs in linear time on what a candidate types, and covers the shapes credentials take in
 * terminals, AI prompts and tool calls, without touching ordinary code. Fake values are built from parts so
 * no scanner mistakes them for real keys.
 */
import { describe, expect, it } from "vitest";
import { captureSections, parseShellHistory } from "../lib/capture/parse.ts";
import { isSecretName, MAX_MASKED_LINE_CHARS, redactLines, redactSecrets, SECRET_MASK as M } from "../lib/capture/redact.ts";

const LONG_LINE_CHARS = 200_000;
const BUDGET_MS = 50;
const LINEAR_BUDGET_MS = 1_000;
const fill = (unit: string, length: number = LONG_LINE_CHARS) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
/** Units that made the old patterns backtrack (KEY inside a long name, an open quote, a name with no value). */
const ATTACKS = ["key", "a_key", "x_TOKEN ", '--token "', "Bearer ", "a=", "API_KEY = ", "://a:", " -u a", "Authorization: ", "mysql -p", "a\t=\t"] as const;

const RUNS = 3;

/** The fastest of three runs: a busy machine can pause any one run, a backtracking pattern is slow in every run. */
const timed = (run: () => unknown): number =>
  Math.min(
    ...Array.from({ length: RUNS }, () => {
      const start = performance.now();
      run();
      return performance.now() - start;
    }),
  );

describe("masking a 200k-character line", () => {
  it.each(ATTACKS)("stays under 50 ms for a line of %j (terminal history and the stored activity)", (unit) => {
    const line = fill(unit);
    redactLines(line.slice(0, 1_000)); // warm the patterns: the first run of a pattern is interpreted
    expect(timed(() => redactLines(line))).toBeLessThan(BUDGET_MS);
    expect(timed(() => parseShellHistory(["#1792968600", line]))).toBeLessThan(BUDGET_MS);
  });

  it("stays linear without the line cut too (the old assignment pattern took 3 s for 20k characters, minutes for these)", () => {
    for (const unit of ["key", "a_key", "API_KEY", "a="]) {
      const line = fill(unit);
      redactSecrets(line.slice(0, 1_000));
      expect(timed(() => redactSecrets(line))).toBeLessThan(LINEAR_BUDGET_MS);
    }
  });

  it("cuts a line before it is masked, so the stored text never holds more than the page shows", () => {
    const [stored] = redactLines(`export API_KEY=${fill("a", 5_000)}`).split("\n");
    expect(stored).toBe(`export API_KEY=${M}`);
    expect(redactLines(fill("b", 5_000))).toHaveLength(MAX_MASKED_LINE_CHARS);
  });

  it("reads a long capture and a long command in linear time (the old reader copied its list per line)", () => {
    const sections = ["@@assess-capture history ok", ...Array.from({ length: 50_000 }, (_, index) => `echo ${index}`), "@@assess-capture end"].join("\n");
    // Generous for a loaded machine: the old reader took seconds here (quadratic), the new one a few milliseconds.
    expect(timed(() => captureSections(sections))).toBeLessThan(LINEAR_BUDGET_MS);
    expect(captureSections(sections).get("history")?.lines).toHaveLength(50_000);
    const oneCommand = ["#1792968600", ...Array.from({ length: 50_000 }, (_, index) => `part ${index} \\`)];
    expect(timed(() => parseShellHistory(oneCommand))).toBeLessThan(LINEAR_BUDGET_MS);
    expect(parseShellHistory(oneCommand)).toHaveLength(1);
  });
});

const STRIPE = `${"sk"}_live_${"a1".repeat(12)}`;
const SLACK = `${"xo"}xb-1234567890-${"b".repeat(16)}`;
const GITLAB = `${"gl"}pat-${"c".repeat(20)}`;
const HUGGING_FACE = `${"h"}f_${"d".repeat(34)}`;
const AWS_TEMPORARY = `${"AS"}IA${"E".repeat(16)}`;

describe("what masking covers", () => {
  it.each([
    // Credentials in a URL: the user and host stay.
    ["psql postgres://ada:hunter2@db.example.com:5432/app", `psql postgres://ada:${M}@db.example.com:5432/app`],
    ["git clone https://ada:s3cr3t-pass@github.com/acme/repo.git", `git clone https://ada:${M}@github.com/acme/repo.git`],
    ["redis-cli -u redis://:topsecret@localhost:6379", `redis-cli -u redis://:${M}@localhost:6379`],
    // -u user:pass (curl), --user=user:pass.
    ["curl -u admin:hunter2 https://api.example.com", `curl -u admin:${M} https://api.example.com`],
    ["curl --user=admin:hunter2 https://api.example.com", `curl --user=admin:${M} https://api.example.com`],
    // Authorization headers: Basic, Bearer, Token, and a bare credential.
    ['curl -H "Authorization: Basic YWRhOmh1bnRlcjI=" x', `curl -H "Authorization: Basic ${M}" x`],
    ["curl -H 'authorization: Bearer abc.def.ghi' x", `curl -H 'authorization: Bearer ${M}' x`],
    ['{"Authorization": "Token 0123456789abcdef"}', `{"Authorization": "Token ${M}"}`],
    ["Authorization: 0123456789abcdefABCDEF", `Authorization: ${M}`],
    // mysql's password glued to -p.
    ["mysql -uroot -phunter2 shop", `mysql -uroot -p${M} shop`],
    ["mysqldump -u root -pS3cret! shop > dump.sql", `mysqldump -u root -p${M} shop > dump.sql`],
    // NAME = value with spaces: a config line, a literal in code.
    ["API_KEY = abc123def456", `API_KEY = ${M}`],
    ['OPENAI_API_KEY = "sk-not-a-real-one"', `OPENAI_API_KEY = ${M}`],
    ['const password = "hunter2";', `const password = ${M};`],
    ["db_password='hunter2' psql", `db_password=${M} psql`],
    ["PGPASSWORD=hunter2 psql -h db", `PGPASSWORD=${M} psql -h db`],
    ["docker build --build-arg=STRIPE_KEY=abc123 .", `docker build --build-arg=STRIPE_KEY=${M} .`],
    ["const apiKey = 'abc123def456';", `const apiKey = ${M};`],
    // Key shapes wherever they appear.
    [`echo ${STRIPE}`, `echo ${M}`],
    [`SLACK=${SLACK}`, `SLACK=${M}`],
    [`git remote add origin https://oauth2:${GITLAB}@gitlab.com/x.git`, `git remote add origin https://oauth2:${M}@gitlab.com/x.git`],
    [`login ${HUGGING_FACE}`, `login ${M}`],
    [`aws sts ${AWS_TEMPORARY}`, `aws sts ${M}`],
    ["echo sk-proj-abcdefghijklmnop", `echo ${M}`],
  ])("masks %s", (text, expected) => {
    expect(redactSecrets(text)).toBe(expected);
  });

  it("leaves ordinary code and commands untouched", () => {
    const code = [
      "const maxTokens = 1000;",
      "for (const key of Object.keys(data)) {",
      "const token = await getToken(user);",
      'const cacheKey = "theme";',
      "if (password === confirm) return;",
      "tokenizer = AutoTokenizer.from_pretrained('bert-base')",
      'password = request.form["password"]',
      'API_KEY = os.environ["API_KEY"]',
      'SECRET_KEY = get_secret("app")',
      "keyboard = Keyboard()",
      "headers: { Authorization: `Bearer ${token}` },",
      "interface Headers { authorization: string }",
      "def check_password(password: str) -> bool:",
      "const tokens = text.split(' ').length",
      "x = a == b",
      "token => token.trim()",
      "git push -u origin main",
      "docker run -u 1000:1000 -p 8080:80 app",
      "mkdir -p src/app && ssh -p 2222 host",
      "curl https://example.com/api?q=1&page=2",
      'import { getToken } from "./auth";',
      "git commit -m 'refresh the token on expiry'",
      "uv run pytest -k lookup",
    ];
    for (const line of code) expect(redactSecrets(line)).toBe(line);
  });

  it("knows a secret name from an ordinary one", () => {
    for (const name of ["OPENAI_API_KEY", "GITHUB_TOKEN", "db_password", "PGPASSWORD", "apiKey", "AWS_SECRET_ACCESS_KEY", "STRIPE_KEY", "client_secret", "privateKey"]) expect(isSecretName(name)).toBe(true);
    for (const name of ["maxTokens", "tokenCount", "cacheKey", "sortKey", "monkey", "keyboard", "TOKEN_URL", "PASSWORD_FILE", "tokenizer"]) expect(isSecretName(name)).toBe(false);
  });
});
