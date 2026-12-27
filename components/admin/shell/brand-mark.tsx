import { classNames } from "../ui/class-names.ts";

const BRAND_NAME = "Coding Assessment";

interface BrandLogoProps {
  readonly className?: string;
}

/** The product name as text: the sidebar header, the phone bar and the login page. */
export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span className={classNames("admin-brand", className)}>
      <span className="admin-wordmark">{BRAND_NAME}</span>
    </span>
  );
}
