/** The icon the roles pages add to the shared set: Reopen role (Lucide style, 16 px, 2 px stroke). */
const PROPS = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "ui-icon" } as const;

export function RotateIcon() {
  return (
    <svg {...PROPS}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 3v6h6" />
    </svg>
  );
}
