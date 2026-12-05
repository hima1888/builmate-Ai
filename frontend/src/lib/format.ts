/** API timestamps are UTC; treat one without an offset as UTC rather than local time. */
export function parseTime(iso: string): Date {
  return new Date(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`);
}

export function timeAgo(iso: string): string {
  const diff = (Date.now() - parseTime(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d ago`;
  return parseTime(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** "Today", "Yesterday", "Previous 7 days", "Previous 30 days", or "Month Year". */
export function dateGroup(iso: string): string {
  const d = parseTime(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = (start.getTime() - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000;
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  if (days < 30) return "Previous 30 days";
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
