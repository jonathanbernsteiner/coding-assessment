import type { StatusView } from "../../../lib/admin/list-status.ts";
import { Chip } from "./chip.tsx";
import { classNames } from "./class-names.ts";

interface StatusChipViewProps {
  readonly view: StatusView;
  /** "dot": the chip with a dot before the label, for tables. */
  readonly variant?: "chip" | "dot";
  /** "beside" (default): the detail word after the chip; "under": on its own line, for narrow cells. */
  readonly detail?: "beside" | "under";
  readonly className?: string;
}

/**
 * A candidate's status as every list shows it: the Invited / Completed / Controlled chip and, when
 * the fine state adds something ("started", "expired", "video missing"), that word in muted 12 px.
 */
export function StatusChipView({ view, variant = "chip", detail = "beside", className }: StatusChipViewProps) {
  return (
    <span className={classNames("ui-status", detail === "under" && "ui-status--under", className)} data-status={view.list} data-fine={view.key}>
      <Chip tone={view.tone} dot={variant === "dot"}>
        {view.label}
      </Chip>
      {view.detail === null ? null : <span className="ui-status-detail">{view.detail}</span>}
    </span>
  );
}
