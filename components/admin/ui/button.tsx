import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { classNames } from "./class-names.ts";

/** Primary (solid), secondary (outline), subtle, ghost, danger (destructive). */
const BUTTON_VARIANTS = ["primary", "secondary", "subtle", "ghost", "danger"] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number];
/** md 36 px, sm 32 px (toolbars, pagination), xs 28 px (icon buttons in a header). */
export type ButtonSize = "xs" | "sm" | "md";

interface ButtonLook {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  /** An icon before the label; alone, it makes a square icon button (give it an aria-label). */
  readonly icon?: ReactNode;
}

/** The class list every button and button-looking link shares. */
export function buttonClass({ variant = "secondary", size = "md" }: ButtonLook, extra?: string): string {
  return classNames("ui-button", `ui-button--${variant}`, size !== "md" && `ui-button--${size}`, extra);
}

export interface ButtonProps extends ButtonLook, ButtonHTMLAttributes<HTMLButtonElement> {
  /** Disables the button and shows the label it is given while the action runs. */
  readonly isBusy?: boolean;
}

/** Primary for the one main action on a page or dialog, secondary for the rest, ghost in toolbars, danger to delete. */
export function Button({ variant, size, icon, isBusy = false, className, children, type = "button", disabled, ...rest }: ButtonProps) {
  const isIconOnly = icon !== undefined && (children === undefined || children === null);
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled === true || isBusy}
      aria-busy={isBusy || undefined}
      className={buttonClass({ variant, size }, classNames(isIconOnly && "ui-button--icon", className))}
    >
      {icon}
      {children}
    </button>
  );
}

export interface ButtonLinkProps extends ButtonLook, Omit<ComponentProps<typeof Link>, "className"> {
  readonly className?: string;
}

/** A link that looks like a button: navigation, not an action. */
export function ButtonLink({ variant, size, icon, className, children, ...rest }: ButtonLinkProps) {
  const isIconOnly = icon !== undefined && (children === undefined || children === null);
  return (
    <Link {...rest} className={buttonClass({ variant, size }, classNames(isIconOnly && "ui-button--icon", className))}>
      {icon}
      {children}
    </Link>
  );
}
