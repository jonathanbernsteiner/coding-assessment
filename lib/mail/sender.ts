/** "Coding Assessment <noreply@example.org>" or "noreply@example.org": the address part. */
const NAMED_ADDRESS_PATTERN = /^[^<>]*<([^<>\s]+)>\s*$/;
/** What a quoted display name must not hold (the settings schema refuses these already). */
const UNSAFE_NAME_CHARS = /["\\<>\p{Cc}]/gu;

export function senderAddressOf(from: string): string {
  return NAMED_ADDRESS_PATTERN.exec(from.trim())?.[1] ?? from.trim();
}

/** `"Coding Assessment Hiring" <noreply@example.org>`. The address stays INVITE_FROM's. */
export function withDisplayName(from: string, displayName: string): string {
  const name = displayName.replace(UNSAFE_NAME_CHARS, "").trim();
  const address = senderAddressOf(from);
  return name === "" ? address : `"${name}" <${address}>`;
}
