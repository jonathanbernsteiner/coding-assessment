import type { NextRequest } from "next/server";
import { loadConfig } from "../../../../lib/config.ts";
import { logError } from "../../../../lib/log.ts";
import { currentReviewer } from "../../../../lib/server/current-reviewer.ts";
import { requestOrigin } from "../../../../lib/server/request-origin.ts";
import { loadSubmissionRows } from "../../../../lib/server/submissions-page.ts";
import { csvFileName, submissionsCsv } from "../../../../lib/submissions/csv.ts";
import { matchingSubmissions, parseSubmissionsQuery } from "../../../../lib/submissions/query.ts";
import { ROUTE_TEXT } from "../../../../lib/server/texts.ts";

export const dynamic = "force-dynamic";

const HTTP_UNAUTHORIZED = 401;
const HTTP_SERVER_ERROR = 500;

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/** Export CSV: every row the Submissions page's search, filters and tile let through (all pages), as a download. Reviewer login required. */
export async function GET(request: NextRequest): Promise<Response> {
  if ((await currentReviewer()) === null) return text(HTTP_UNAUTHORIZED, ROUTE_TEXT.loggedOut);
  try {
    const now = new Date();
    const query = parseSubmissionsQuery(Object.fromEntries(request.nextUrl.searchParams));
    const [rows, origin] = await Promise.all([loadSubmissionRows(now), requestOrigin(loadConfig().appBaseUrl)]);
    const csv = submissionsCsv(matchingSubmissions(rows, query, now), origin);
    return new Response(csv, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${csvFileName(now)}"`, "Cache-Control": "no-store" },
    });
  } catch (error: unknown) {
    logError("Export submissions", error);
    return text(HTTP_SERVER_ERROR, ROUTE_TEXT.exportFailed);
  }
}
