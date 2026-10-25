/** Line icons the Challenges pages need beyond the shared set (lucide shapes, 16 px, 2 px stroke). */
import { Icon } from "../../icons.tsx";

const ICON_CLASS = "ui-icon";

export const UploadIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M12 3v12" />
    <path d="m17 8-5-5-5 5" />
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
  </Icon>
);

export const CopyToIcon = () => (
  <Icon className={ICON_CLASS}>
    <rect width="14" height="14" x="8" y="8" rx="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </Icon>
);

export const SendIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M14.5 9.5 9 15" />
    <path d="m21.9 3.1-7.4 18.1a.5.5 0 0 1-.9 0L9.9 14.1 3.8 10.4a.5.5 0 0 1 0-.9L21.4 2.2a.5.5 0 0 1 .5.9Z" />
  </Icon>
);

export const PencilIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M21.2 6.4a2 2 0 0 0 0-2.8l-.8-.8a2 2 0 0 0-2.8 0L4 16.4V20h3.6Z" />
    <path d="m15 5 4 4" />
  </Icon>
);

export const TrashIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M3 6h18" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </Icon>
);

export const ExternalLinkIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </Icon>
);

export const ArchiveIcon = () => (
  <Icon className={ICON_CLASS}>
    <rect width="20" height="5" x="2" y="3" rx="1" />
    <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
    <path d="M10 12h4" />
  </Icon>
);

export const ArchiveRestoreIcon = () => (
  <Icon className={ICON_CLASS}>
    <rect width="20" height="5" x="2" y="3" rx="1" />
    <path d="M4 8v11a2 2 0 0 0 2 2h2" />
    <path d="M20 8v11a2 2 0 0 1-2 2h-2" />
    <path d="m9 15 3-3 3 3" />
    <path d="M12 12v9" />
  </Icon>
);

export const TagIcon = () => (
  <Icon className={ICON_CLASS}>
    <path d="M12.6 2.6a2 2 0 0 0-1.4-.6H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l9.3 9.3a2 2 0 0 0 2.8 0l7.2-7.2a2 2 0 0 0 0-2.8Z" />
    <circle cx="7.5" cy="7.5" r="1" />
  </Icon>
);
