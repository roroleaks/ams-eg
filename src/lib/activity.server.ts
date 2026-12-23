import type { SupabaseClient } from "@supabase/supabase-js";
import type { EventRow } from "@/lib/activity-metrics";

export { summarize, uniqueProductViews, type EventRow } from "@/lib/activity-metrics";

/** Small TTL cache so role lookups never add latency to the clinical flow. */
const roleCache = new Map<string, { role: string; expires: number }>();

export async function roleFor(supabase: SupabaseClient<any>, userId: string): Promise<string> {
  const hit = roleCache.get(userId);
  if (hit && hit.expires > Date.now()) return hit.role;
  let role = "registered";
  try {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const roles = (data ?? []).map((r: { role: string }) => r.role);
    role = roles.includes("admin")
      ? "admin"
      : roles.includes("owner")
        ? "owner"
        : roles.includes("medical_editor")
          ? "medical_editor"
          : (roles[0] ?? "registered");
  } catch {
    /* best effort */
  }
  roleCache.set(userId, { role, expires: Date.now() + 5 * 60 * 1000 });
  return role;
}

export function countBy(rows: EventRow[], key: keyof EventRow, limit = 10) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const v = r[key];
    if (typeof v !== "string" || !v) continue;
    map.set(v, (map.get(v) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function since(days: number): string {
  return new Date(Date.now() - days * 86400_000).toISOString();
}

/** Exclusive upper bound; a date-only value includes that whole day. */
export function endOfRange(to: string): string {
  const t = new Date(to).getTime();
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(to) ? t + 86400_000 : t + 1).toISOString();
}

/** Daily buckets for the trend chart, using the same definitions as the summary cards. */
export function dailySeries(rows: EventRow[], days: number) {
  const buckets = new Map<string, { date: string; searches: number; views: number; reports: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10);
    buckets.set(d, { date: d, searches: 0, views: 0, reports: 0 });
  }
  for (const r of rows) {
    const d = r.created_at.slice(0, 10);
    const b = buckets.get(d);
    if (!b) continue;
    if (r.event_type === "search_performed") b.searches += 1;
    else if (r.event_type === "product_details_opened") b.views += 1;
    else if (r.event_type === "report_generated") b.reports += 1;
  }
  return [...buckets.values()];
}

