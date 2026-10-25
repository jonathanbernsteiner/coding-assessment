import { EMAIL_TYPE_INFO, EMAIL_TYPES, type EmailTemplate, type EmailType } from "../../../lib/mail/email-types.ts";
import { ConfigRow, SettingsCard } from "../../admin/settings/settings-rows.tsx";
import { ButtonLink } from "../../admin/ui/button.tsx";
import { Chip } from "../../admin/ui/chip.tsx";
import { ChevronRightIcon } from "../../admin/ui/icons.tsx";
import { EMAILS_TEXT } from "./texts.ts";

interface TemplateListProps {
  readonly saved: Readonly<Record<EmailType, EmailTemplate>>;
  readonly defaults: Readonly<Record<EmailType, EmailTemplate>>;
  /** The editor of one type: /r/settings/emails/<type>. */
  readonly hrefOf: (type: EmailType) => string;
}

const TEXT = EMAILS_TEXT.list;
const isChanged = (saved: EmailTemplate, defaults: EmailTemplate) => saved.subject !== defaults.subject || saved.body !== defaults.body || saved.buttonLabel !== defaults.buttonLabel;

/** The Templates section: one settings row per email (its name, when it goes out), "Edited" once it differs from the default, and Edit. */
export function TemplateList({ saved, defaults, hrefOf }: TemplateListProps) {
  return (
    <section className="settings-form" aria-label={TEXT.heading}>
      <h2 className="dx-settings-heading">{TEXT.heading}</h2>
      <SettingsCard>
        {EMAIL_TYPES.map((type) => (
          <ConfigRow key={type} label={EMAIL_TYPE_INFO[type].label} hint={EMAIL_TYPE_INFO[type].when}>
            {isChanged(saved[type], defaults[type]) ? <Chip tone="info" title={TEXT.editedHint}>{TEXT.edited}</Chip> : null}
            <ButtonLink size="sm" href={hrefOf(type)} aria-label={TEXT.editLabel(EMAIL_TYPE_INFO[type].label)}>
              {TEXT.edit}
              <ChevronRightIcon />
            </ButtonLink>
          </ConfigRow>
        ))}
      </SettingsCard>
    </section>
  );
}
