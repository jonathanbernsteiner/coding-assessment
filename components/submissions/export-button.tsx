"use client";

import { DownloadIcon } from "../admin/board/board-icons.tsx";
import { Button } from "../admin/ui/button.tsx";
import { SUBMISSIONS_TEXT as TEXT } from "./texts.ts";

/**
 * "Export CSV" as a labelled ghost button at the toolbar's right end.
 * A plain navigation: the response is an attachment, so the page stays.
 */
export function ExportButton({ href }: { readonly href: string }) {
  return (
    <Button variant="ghost" size="sm" icon={<DownloadIcon />} onClick={() => window.location.assign(href)}>
      {TEXT.exportCsv}
    </Button>
  );
}
