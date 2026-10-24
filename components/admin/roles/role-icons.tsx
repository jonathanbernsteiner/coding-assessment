/** The two icons the roles pages add to the shared set: a plus for New role, a circled check for Mark as filled (Lucide style, 16 px, 2 px stroke). */
const PROPS = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "ui-icon" } as const;

export function PlusIcon() {
  return (
    <svg {...PROPS}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </svg>
  );
}

export function CircleCheckIcon() {
  return (
    <svg {...PROPS}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function RotateIcon() {
  return (
    <svg {...PROPS}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 3v6h6" />
    </svg>
  );
}
