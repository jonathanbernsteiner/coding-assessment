/** "1 file", "3 files": a count and its word, an s for anything but one. */
export const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? "" : "s"}`;
