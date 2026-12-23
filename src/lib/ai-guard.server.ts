import { getRequestHeader } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface Caller {
  userId: string;
  supabase: SupabaseClient<Database>;
}

/** Returns true when the signed-in user has the permission explicitly disabled. */
export async function permissionDenied(
  caller: Caller,
  column: "can_search" | "can_summarize",
): Promise<boolean> {
  const { data } = await caller.supabase
    .from("user_permissions")
    .select(column)
    .eq("user_id", caller.userId)
    .maybeSingle();
  return Boolean(data && (data as Record<string, unknown>)[column] === false);
}

const buckets = new Map<string, { count: number; reset: number }>();

export function clientKey(prefix: string, userId: string | null): string {
  if (userId) return `${prefix}:u:${userId}`;
  const ip =
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anon";
  return `${prefix}:ip:${ip}`;
}

/** Silent, in-memory sliding window limiter. Throws a friendly error when exceeded. */
export function enforceRateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now > v.reset) buckets.delete(k);
    }
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw new Error("You've reached the temporary usage limit. Please try again in a few minutes.");
  }
}
