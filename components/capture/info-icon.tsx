import { Icon } from "../icons.tsx";

/** Lucide "info": a circle with an i. */
export const InfoIcon = () => (
  <Icon className="ui-icon">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </Icon>
);
