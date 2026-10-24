/** Arrow key focus inside an open menu: the next or previous enabled item, wrapping around. Pure. */
export function nextFocusIndex(current: number, count: number, key: string): number | null {
  if (count === 0) return null;
  if (key === "ArrowDown") return (current + 1 + count) % count;
  if (key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}
