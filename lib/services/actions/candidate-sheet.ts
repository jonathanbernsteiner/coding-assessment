/**
 * The pasted or chosen file of "Add candidates from a file": CSV or TSV, the first
 * row names the columns ("name,email"), email required, name optional. Pure.
 */
import { inviteEmailSchema } from "../../invite/schema.ts";

export interface SheetRow {
  readonly name: string;
  readonly email: string;
}

export interface ParsedSheet {
  readonly rows: readonly SheetRow[];
  /** What was skipped and why, one line per bad row, for the dialog. */
  readonly problems: readonly string[];
}

const COLUMN_NAMES = { email: ["email", "e-mail", "email address"], name: ["name", "full name", "candidate", "candidate name"] } as const;
const QUOTE = '"';

export const SHEET_MESSAGES = {
  noHeader: "Start with a header row such as name,email.",
  noEmailColumn: "No email column found. Name a column \"email\" in the first row.",
  badEmail: (line: number, value: string) => `Row ${line}: "${value}" is not an email address.`,
  repeated: (line: number, email: string) => `Row ${line}: ${email} appears more than once; kept the first.`,
} as const;

const SEPARATORS = ["\t", ";", ","] as const;
const countOf = (text: string, separator: string) => text.split(separator).length - 1;

/** The separator the header uses most: tab, semicolon or comma; comma when it has none. */
export function separatorOf(header: string): string {
  return SEPARATORS.reduce<string>((best, separator) => (countOf(header, separator) > countOf(header, best) ? separator : best), ",");
}

/** One line into cells; double quotes wrap a cell and "" inside is a quote. */
export function splitCells(line: string, separator: string): readonly string[] {
  const cells: string[] = [];
  let cell = "";
  let isQuoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index] ?? "";
    if (char === QUOTE && isQuoted && line[index + 1] === QUOTE) {
      cell += QUOTE;
      index += 1;
    } else if (char === QUOTE) isQuoted = !isQuoted;
    else if (char === separator && !isQuoted) {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  return [...cells, cell].map((value) => value.trim());
}

const columnIndex = (header: readonly string[], names: readonly string[]) => header.findIndex((cell) => names.includes(cell.toLowerCase()));

/** "jane" from "jane@x.com": the name when the sheet has none. */
const nameFromEmail = (email: string) => email.split("@")[0] ?? email;

export function parseCandidateSheet(text: string): ParsedSheet {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").filter((line) => line.trim() !== "");
  const [headerLine = "", ...rest] = lines;
  const separator = separatorOf(headerLine);
  const header = splitCells(headerLine, separator);
  const emailAt = columnIndex(header, COLUMN_NAMES.email);
  const nameAt = columnIndex(header, COLUMN_NAMES.name);
  if (lines.length === 0) return { rows: [], problems: [SHEET_MESSAGES.noHeader] };
  if (emailAt === -1) return { rows: [], problems: [SHEET_MESSAGES.noEmailColumn] };
  const seen = new Set<string>();
  return rest.reduce<ParsedSheet>(
    (parsed, line, index) => {
      const cells = splitCells(line, separator);
      const lineNumber = index + 2;
      const email = inviteEmailSchema.safeParse(cells[emailAt] ?? "");
      if (!email.success) return { ...parsed, problems: [...parsed.problems, SHEET_MESSAGES.badEmail(lineNumber, cells[emailAt] ?? "")] };
      if (seen.has(email.data)) return { ...parsed, problems: [...parsed.problems, SHEET_MESSAGES.repeated(lineNumber, email.data)] };
      seen.add(email.data);
      const name = (nameAt === -1 ? "" : (cells[nameAt] ?? "")) || nameFromEmail(email.data);
      return { ...parsed, rows: [...parsed.rows, { name, email: email.data }] };
    },
    { rows: [], problems: [] },
  );
}
