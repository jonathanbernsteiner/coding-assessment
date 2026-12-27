/** No reset link for one's own row, a recovery codes dialog Escape cannot close. */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog } from "../components/admin/ui/dialog.tsx";
import { type TeamRowData, teamRow } from "../components/team/team-rows.tsx";

const person: TeamRowData = { id: "m1", name: "Lena Owner", email: "lena@example.org", role: "owner", displayName: null, date: "Oct 25, 2026", sortDate: "2026-10-25T10:00:00.000Z", hasTwoFactor: true };
const actionsOf = (selfId: string | null) => teamRow(person, { canManage: true, selfId, onAction: () => undefined }).cells.actions;

describe("own row and dialogs", () => {
  it("offers no row menu on one's own row, the full one on a teammate's", () => {
    expect(actionsOf("m1")).toBeNull();
    expect(actionsOf("someone-else")).not.toBeNull();
  });

  it("has no X on a dialog that is not dismissable", () => {
    const html = (isDismissable: boolean) => renderToStaticMarkup(h(Dialog, { title: "Save your recovery codes", onClose: () => undefined, isDismissable, children: "codes" }));
    expect(html(false)).not.toContain('aria-label="Dismiss"');
    expect(html(true)).toContain('aria-label="Dismiss"');
  });
});
