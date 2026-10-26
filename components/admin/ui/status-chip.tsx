import type { StatusView } from "../../../lib/admin/list-status.ts";
import { Chip, STATUS_CHIP_CLASS } from "./chip.tsx";
import { classNames } from "./class-names.ts";

interface StatusChipViewProps {
  readonly view: StatusView;
  readonly className?: string;
}

/**
 * A candidate's status as every list, card and header shows it: the chip alone, Not started, In progress, Review
 * pending, Reviewed or Expired. `data-fine` keeps the fine state for tests and styles.
 */
export function StatusChipView({ view, className }: StatusChipViewProps) {
  return (
    <span className={classNames("ui-status", className)} data-status={view.list} data-fine={view.key}>
      <Chip tone={view.tone} className={STATUS_CHIP_CLASS}>
        {view.label}
      </Chip>
    </span>
  );
}
