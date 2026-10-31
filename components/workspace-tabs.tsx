export const WORKSPACE_TABS = [
  { id: "instructions", label: "Instructions" },
  { id: "tools", label: "AI tools" },
] as const;
export type WorkspaceTabId = (typeof WORKSPACE_TABS)[number]["id"];

interface WorkspaceTabListProps {
  readonly selected: WorkspaceTabId;
  readonly onSelect: (tab: WorkspaceTabId) => void;
}

/** The two tabs on the workspace page: Instructions and AI tools. */
export function WorkspaceTabList({ selected, onSelect }: WorkspaceTabListProps) {
  return (
    <div className="tabs" role="tablist">
      {WORKSPACE_TABS.map(({ id, label }) => (
        <button key={id} type="button" role="tab" className="tab" aria-selected={selected === id} onClick={() => onSelect(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}
