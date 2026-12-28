/** Index movement for a horizontal tablist, in its visual reading direction. */
export function tabIndexForKey(key: string, index: number, count: number, rtl = false): number | null {
  if (count < 1) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return null;
  const step = (key === "ArrowRight" ? 1 : -1) * (rtl ? -1 : 1);
  return (index + step + count) % count;
}
