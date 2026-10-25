import { Icon } from "../../icons.tsx";

/** Line icons only the AI chats tab needs, in the shared 16 px Lucide style. */
const ICON_CLASS = "ui-icon";

/** The AI chats tab (lucide "messages-square"). */
export const PromptsIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
    <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
  </Icon>
);

/** A folded list of tool calls (lucide "wrench"). */
export const ToolCallIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </Icon>
);
